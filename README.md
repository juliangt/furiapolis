# FURIAPOLIS

**Furiápolis** is a 3D browser game: an adventure of architectural puzzles, vertical exploration and mechanical stealth with an industrial expressionist / Art Déco aesthetic (à la _Metropolis_). This repository holds the game and its architecture: render loop, decoupled state management, Blender asset pipeline and the gameplay systems built on them.

Design lives in [`docs/`](./docs): the [GDD](./docs/gdd_furiapolis.md), the [specification](./docs/spec/README.md) and the [stage plan](./docs/plan/README.md). **Stages E01–E07 are implemented**: asset pipeline, character controller and orbital camera, the Diapasón frequency system, Schematic Vision, Harmony / Calibration / save, the 20-piece modular kit and Level 1 in graybox. What exists and what is missing, per requirement, is tracked in [SPEC 01](./docs/spec/01-requisitos-funcionales.md).

If you are working on this repository with AI agents, read [`AGENTS.md`](./AGENTS.md) — it defines the mandatory system rules.

![stack](https://img.shields.io/badge/React%2019-TypeScript%20strict-blue) ![three](https://img.shields.io/badge/three.js-r187-green) ![vite](https://img.shields.io/badge/Vite%208-Rolldown-purple)

## Stack

| Layer          | Technology                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------- |
| Bundler        | Vite 8 (+Rolldown), `@/` alias → `src/`                                                                 |
| UI             | React 19, TypeScript 6 (`strict: true`)                                                                 |
| 3D engine      | `three` + `@react-three/fiber` + `@react-three/drei`                                                     |
| Physics        | `@react-three/rapier` (Rapier 0.19): kinematic character controller, fixed level colliders, kinematic carriers. No dynamic bodies in gameplay |
| Post-processing| `@react-three/postprocessing` (Bloom + Vignette + Chromatic Aberration + ACES)                            |
| State          | `zustand` (stores outside React) + module-level runtimes for per-frame data                             |
| Audio          | Web Audio API, fully procedural (no samples)                                                            |
| Tests          | Vitest (pure rules and pure math)                                                                       |
| Quality        | ESLint (flat) + Prettier + `tsc -b`                                                                      |

## Getting started

```bash
npm install
npm run dev          # http://localhost:5173
```

The default scene is still the scaffold demo. Level 1 and the test rooms are **dev-only scenes**, selected with a URL parameter in `npm run dev`:

| URL                    | Scene                                                                                  |
| ---------------------- | -------------------------------------------------------------------------------------- |
| `?scene=level1`        | Level 1 graybox, start to finish (the campaign boot flow arrives with stage E07e)      |
| `?scene=sandbox`       | Game-feel sandbox: ramps, stairs, jump gaps, thin-wall corridor, kill pit              |
| `?scene=frequency`     | Diapasón / Harmony / Calibration test room                                             |
| `?scene=kit`           | Modular kit showcase (20 pieces + assembly demos)                                      |

Each dev scene exposes `window.__*` verification bridges (teleport, slot fill, state dumps); they are stripped from production builds.

| Script                                  | What it does                                                          |
| --------------------------------------- | ---------------------------------------------------------------------- |
| `npm run build`                         | Typecheck (`tsc -b`) + production build                                |
| `npm run typecheck` / `lint` / `test`   | Verification and unit tests                                            |
| `npm run format`                        | Prettier                                                               |
| `npm run assets:verify`                 | Loads every `.glb` with the game's GLTFLoader (Draco included), checks budgets and registry ↔ disk consistency |
| `npm run assets`                        | ⚠ Regenerates the test fixtures **and overwrites `public/models/kit/wall-brick-straight.glb`** (the real KIT-01 piece) with a 12-triangle placeholder. Do not run it on a tree with real assets until [#36](https://github.com/juliangt/furiapolis/issues/36) is fixed |

## Architecture

```text
src/
├── core/                      # Pure logic: no Three.js / React / Rapier
│   ├── config/                # Every tunable: player, input, camera, physics, frequency, harmony,
│   │                          #   balance, audio, vision, levels, environment, quality, assets, game
│   ├── events/                # Typed event bus (TypedEventBus + GameEventMap)
│   ├── input/                 # Semantic input snapshot (keyboard + mouse + gamepad), camera orbit deltas
│   ├── store/                 # Zustand stores (9): game, tool, harmony, balance, save, checkpoint,
│   │                          #   settings, vision, debug
│   ├── systems/               # Pure rules + tests: frequency, absorb, inject, pulse, targeting,
│   │                          #   calibration, harmony, balance, save
│   └── audio/                 # Web Audio engine, band tones, heartbeat, event-bus hooks
├── assets-pipeline/           # Blender asset infrastructure
│   ├── loaders/               # useBlenderModel (Draco + cache), AssetCache, preload
│   ├── registry.ts            # Central manifest: ids → .glb paths
│   ├── named-nodes-context.ts # Context + hooks for named nodes
│   └── BlenderAsset.tsx       # Generic .glb instancing component (render only: no colliders)
├── entities/                  # Gameplay entities (composed from the two base ones)
│   ├── BaseActor.tsx          # Physics body + placeholder visual + onTick hook
│   ├── InteractiveNode.tsx    # Hover/activation via event bus
│   ├── Player.tsx             # Kael: kinematic character controller (+ pure playerMovement, respawnController)
│   ├── FrequencyNode.tsx      # Declarative emitter / receiver
│   ├── CalibrationStation.tsx # Checkpoint + Stability restore
│   ├── KillVolume.tsx         # Fall → respawn
│   └── DamageVolume.tsx       # Harmful AABBs + single per-frame tick owner
├── scene/                     # R3F layer: render + composition
│   ├── Experience.tsx         # Main composition + `?scene=` dev switch
│   ├── CameraRig.tsx          # Declarative camera modes; orbital third-person with boom collision
│   ├── EnvironmentRig.tsx     # Global lighting + fog   ·   PostFX.tsx   ·   WorldBounds.tsx
│   ├── *System.tsx            # Frame systems: Targeting, Absorb, Inject, Invert, Pulse, HarmonyDeath
│   ├── levels/                # levelFramework.tsx + level-01/ (entry, data file, 4 puzzle mechanisms)
│   ├── vision/                # Schematic Vision: material swap, outline effect, reveal layers
│   └── sandbox/               # Dev scenes: game-feel sandbox, frequency test room, kit showcase
├── ui/                        # Overlay HTML layer: HUD, Reticle, SlotHUD, LoadingScreen, DebugPanel
└── App.tsx                    # Canvas + Suspense + UI
```

### Dependency rules (prevent coupling)

```text
core/config ← core/events ← core/store ← { assets-pipeline, entities, scene, ui }
```

- **core** never imports from upper layers. It is pure and testable without DOM/WebGL.
- **scene** composes; it does not decide. Rules live in `core`; parameters in `core/config`.
- **ui** only talks to stores and runtimes; the scene does not import UI and vice versa.
- Cross-cutting communication travels through the **event bus** or **stores**, never through direct references between subsystems.
- **Per-frame data lives in module-level runtimes** (`playerRuntime`, `targetingRuntime`, the node and volume registries), never in a store or in React state (AGENTS.md rule 1).

### Frame pipeline

The Diapasón systems mount in a fixed order, and order matters: `TargetingSystem → AbsorbSystem → InjectSystem → InvertSystem → PulseSystem`. The damage coordinator mounts after its volumes; kinematic carriers mount before `<Player>`. `readInput()` is consumed exactly once per frame, in the player tick.

### Typed data flow

```text
RMB over a receiver
  ──► InjectSystem: validateInject (pure) ──► 0.3 s cast
  ──► setReceiverBusy + setReceiverCurrentEffect ──► gameEvents.emit('frequency:injected')
  ──► the puzzle mechanism consumes the effect ──► audio hook and reticle react on the bus
```

## Blender asset pipeline

The end-to-end flow (headless script or prompt → export checklist → Draco → registry entry → `assets:verify`) is documented in [docs/blender/README.md](docs/blender/README.md); asset ids are frozen in [docs/blender/ASSET-IDS.md](docs/blender/ASSET-IDS.md).

1. Produce the model. The modular kit is generated by reproducible Python scripts run in headless Blender (`scripts/blender/kitNN_*.py`).
2. Export as **glTF 2.0 (.glb)** with named objects (names arrive in `nodes`).
3. Place it in `public/models/<category>/` and register it in `src/assets-pipeline/registry.ts`:

```ts
export const MODEL_ASSETS = {
  'kit.wall-brick-straight': { url: '/models/kit/wall-brick-straight.glb', draco: true, source: 'blender-export' },
};
```

4. Use it: `<BlenderAsset asset="kit.wall-brick-straight" position={[0, 0, 0]} />` or `useBlenderModel(id)` (exposes `animations` too). Never a loose path or a direct `useGLTF`.
5. **Models carry no collision.** Walkable and solid geometry is declared separately in the level data ([SPEC 13 §2](./docs/spec/13-fisica-plataformas-peligros.md)).

For **Draco** compression: `gltf-pipeline -i in.glb -o out.glb --draco.compressionLevel 7` and set `draco: true` (the decoder path is in `core/config/assets.config.ts`; self-hosting arrives with stage E20).

### Consuming named nodes

```tsx
<BlenderAsset asset="kit.valve-giant">
  <Anchor toNode="Handwheel_Spin" /> {/* or inside the subtree: */}
</BlenderAsset>;

// In any child of the asset:
const wheel = useNamedNode('Handwheel_Spin');
```

Also available: `useNamedNodes()` (full map), `nodeName="…"` (renders only that subtree) and `onNodesReady={(nodes) => …}`.

## How to extend

- **New level:** three pieces — a `LevelDefinition` in `core/config/levels.config.ts`, a data file `scene/levels/level-NN/level-NN.data.ts` (transforms, ids, mechanism constants) and a thin `LevelNN.tsx` that maps the data onto the shared pieces of `levelFramework.tsx` ([SPEC 02 §2.6](./docs/spec/02-requisitos-tecnicos.md)).
- **New entity:** compose `BaseActor` or `InteractiveNode` (AGENTS.md rule 2); use `onTick(body, delta)` for per-frame behavior.
- **New camera mode / new event / new tunable:** add an entry to `CAMERA_CONFIG.modes`, to `GameEventMap`, or to the matching `core/config/*.ts` module. The rigs and systems do not change.
- **Visual tweak:** global light and palette in `core/config/environment.config.ts`, per-level fog and accents in `core/config/levels.config.ts`, post-processing in `quality.config.ts`.

## Conventions

- **Language:** code, comments, commits and issues in English. Player-facing content (UI, signs, dialogue) is Spanish through the text catalog (AGENTS.md rule 4). That layer is pending (stage E07e); meanwhile new player-facing strings are centralized in `core/config/`, never written in components ([SPEC 11 §6](./docs/spec/11-ui-hud.md)).
- Imports with the `@/` alias; barrel files (`index.ts`) per module.
- Imperative mutation of three.js objects only inside R3F hooks (documented with lint exceptions where applicable).
- The `.glb` files under `public/models/kit/` are real Blender exports; only `public/models/test/` holds generated fixtures.

## Roadmap

The staged plan, with execution status and per-stage issues, is [docs/plan/README.md](./docs/plan/README.md). Next up: gameplay and physics fixes (camera input, game clock and pause, line-of-sight targeting), level physics (kit collision, generic kinematic carriers), the rigged player character, the campaign boot flow and the text catalog — then the Level 1 art pass that closes milestone M1.
