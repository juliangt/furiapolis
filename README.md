# FURIÁPOLIS

[![React 19](https://img.shields.io/badge/React-19-blue)](https://react.dev)
[![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-blue)](./tsconfig.json)
[![React Three Fiber v9](https://img.shields.io/badge/R3F-v9-green)](https://r3f.docs.pmnd.rs)
[![Rapier](https://img.shields.io/badge/Physics-Rapier-orange)](https://rapier.rs)
[![Zustand](https://img.shields.io/badge/State-Zustand-brown)](https://zustand.docs.pmnd.rs)
[![three.js r187](https://img.shields.io/badge/three.js-r187-black)](https://threejs.org)
[![Vite 8](https://img.shields.io/badge/Vite-8-purple)](https://vite.dev)
[![Tests](https://img.shields.io/badge/Tests-Vitest-yellow)](https://vitest.dev)

**Furiápolis** is a 3D browser game: an adventure of architectural puzzles, vertical exploration and mechanical stealth. You are **Kael**, a Tuner of the Watchmakers' Guild, ascending a vertical megacity to restore harmonic synchrony between the worker underworld and the crystal towers before a catastrophic resonance tears the city apart — no armed combat, only the **Chronometric Tuning Fork** (a frequency capture/injection tool), stealth against security automata, and one binary decision per level: the **Balance of Furiápolis**.

<!-- Screenshots/GIFs pending: this slot will show in-game captures of the Abysmal stratum, the Schematic Vision mode and the MOLOCH-DEL-PLATA arena. -->

---

## Table of contents

- [Project overview](#project-overview)
- [Inspirations](#inspirations)
- [The game](#the-game)
- [Levels](#levels)
- [Characters](#characters)
- [Game mode](#game-mode)
- [Labels](#labels)
- [Installation](#installation)
- [Scripts](#scripts)
- [Architecture](#architecture)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

## Project overview

- **Genre:** architectural-puzzle adventure, vertical exploration and mechanical stealth, third person, single player.
- **Platform:** desktop web browser (keyboard + mouse or gamepad; no mobile/touch support).
- **Aesthetic:** German Expressionism (*Metropolis*, 1927) fused with Art Déco / monumental porteño architecture (Buenos Aires).
- **Tech stack:** React 19 + TypeScript (strict) + React Three Fiber v9 + Rapier physics (`@react-three/rapier`) + Zustand, rendered with three.js r187, bundled with Vite 8, tested with Vitest. Audio is fully procedural (Web Audio API, no samples); art assets are Blender `.glb` files.
- **Languages:** the game itself is Spanish-only (player-facing strings live in a central i18n catalog, `src/core/i18n/`); all code, comments, docs and commits are English.

## Inspirations

Stated in the [GDD](./docs/gdd_furiapolis.md):

- **Metropolis (Fritz Lang, 1927)** — the primary aesthetic and narrative reference: subterranean worker machine-halls, aerial walkways, expressionist lighting and shadows, the machine-human (the Watcher automata).
- **Buenos Aires architecture** — Art Déco and rationalist porteño landmarks reimagined as playable levels: the Palacio de las Aguas Corrientes, the Usina del Riachuelo, Puerto Madero's docks and the Nicolás Avellaneda transporter bridge, the Barolo Palace (blended with Rotwang's lab), the Teatro Colón, the Kavanagh building, the Confitería del Molino and the Obelisco.

## The game

Furiápolis is a vertical megacity on a foggy estuary, operating as a single mechanical-electrical organism ruled by the **Ten-Hour Clock**. The city is split into four vertical strata:

| Stratum | Depth | Atmosphere |
| --- | --- | --- |
| **Abysmal** (subte & estuary boilers) | −60 m to −20 m | Dense volcanic-orange fog, hard shadows, brick vaults and riveted iron |
| **Portuary & industrial** (docks & silos) | −20 m to +15 m | Wet grey-blue haze, sodium lights, searchlights, fine rain |
| **Civic & residential** (avenues & arcades) | +15 m to +120 m | Dark streets vs. monumentally lit Art Déco façades, verdigris domes |
| **Celeste** (crystal towers & eternal gardens) | +120 m to +350 m | Blinding golden light, stormy horizon, constant wind |

**Objective:** as Kael, ascend the campaign (one full cycle of the Ten-Hour Clock, −60 m → +350 m), reactivating the machinery of each district with the Tuning Fork. At the end of each level a **Main Distribution Valve** asks a binary choice — divert energy **to the Towers (+1 Crystal)** or **to the Underworld (+1 Iron)** — and the balance of those 8 decisions, plus the outcome of the final boss, decides one of **3 endings** (Mediator / Crystal Tower / Iron Underworld, implemented in `src/scene/levels/endings/`).

**Win condition:** bring the final boss, MOLOCH-DEL-PLATA (the Heart of Furiápolis), to **Zero Harmony** (0 Hz offset between the Heart and the city). **Lose condition:** Kael's **Harmonic Stability** reaching zero (no numeric health bar; the interface degrades audiovisually instead), or falling into kill volumes — death respawns at the last **Calibration Station** (checkpoint).

## Levels

The 8-level vertical campaign, as defined in `src/core/config/levels.config.ts` and [SPEC 09](./docs/spec/09-niveles.md). All eight are playable (starting from graybox builds progressively replaced by kit art):

| # | Level (Spanish title) | Depth plate | Stratum | Puzzles & key mechanics |
| --- | --- | --- | --- | --- |
| 1 | **Las Bóvedas del Subte Profundo** | −60 m | Abysmal | Absorb/inject tutorial: sync traction motors, move wagons on rotating tracks (`PUZ-01-A..D`) |
| 2 | **La Usina del Riachuelo** | −30 m | Abysmal | **Phase inversion**: alternate steam flow between ascending/descending pistons to climb the hall; boiler pressure stabilization and the master valve with a 90 s cycle (`PUZ-02-A..C`) |
| 3 | **Los Diques y el Puente Transbordador** | 0 m (port) | Portuary | Moving-platform sync: gondola of the transporter bridge, gantry-crane alignment, timing-hop lane over the north river, and the Rail Hound braking puzzle (0 Hz / sample discard) (`PUZ-03-A..D`) |
| 4 | **El Palacio de las Aguas y los Tanques** | +25 m | Portuary | Pressure/water-level puzzles: pump frequencies raise or lower water in sealed chambers; ordered 3-valve crossing; column-hall traversal past Watchers (`PUZ-04-A..C`) |
| 5 | **Las Galerías de la Avenida Colosal** | +60 m | Civic | **Stealth & shadow manipulation**: rotate monumental searchlights to create shadow corridors past Watcher automata; absorb 2 turret motors at the safe sweep moment (`PUZ-05-A..C`) |
| 6 | **El Teatro Colón Mecánico** | +95 m | Civic | **Chain resonance**: fire frequencies in order before the echo dissipates; mobile boxes to the rotating stage (angular carry); dual-band double gate (a two-slot skill check) (`PUZ-06-A..C`) |
| 7 | **La Torre Barolo-Rotwang** | +140 → +240 m | Celeste | **Altered gravity & high frequency**: 0.3× vertical jumps, inverted walkway, spark-swarm coil corridor and Varga's lab 3-step emitter disconnection (`PUZ-07-A..D`) |
| 8 | **La Arena del Corazón** (Cúpula de Babel) | +350 m | Celeste | **Boss arena**: the suspended MOLOCH core ringed by 4 concentric rotating ring-walkways; 3 phases ending in Zero Harmony (see [SPEC 08](./docs/spec/08-jefe-final.md)) |

Every level (except the boss arena) also ends with a **Balance Valve** decision and contains ≥ 2 **Calibration Stations** (restore stability to 100 % and save). The Confitería del Molino Aéreo appears as a narrative interlude, not a playable level.

## Characters

- **Kael (the Tuner — protagonist, player character):** veteran technician of the Watchmakers' Guild. Heavy dark leather-and-wool raincoat, insulated boots, a monocular optical visor over the left eye. His signature ability is the **Chronometric Tuning Fork** mounted on his right forearm (model in `src/entities/KaelModel.tsx`; character rig tracked in [SPEC 06](./docs/spec/06-personaje-camara-input.md)).
- **Clara, the Voice of the Tunnels** (inspired by Maria): hydraulic engineer and spiritual leader of the underground shifts. Never appears physically; speaks through bronze acoustic tubes and maintenance radios, warning about steam leaks and secret worker routes (dialogue beats per level in the i18n catalog).
- **Aurelio Vance, Director of the Tower** (inspired by Joh Fredersen): chief architect of the Crystal Board, projected on giant monochrome façade screens; offers express elevators and master plans if Kael prioritizes power to the upper towers.
- **Dr. Varga** (inspired by Rotwang): disgraced ex-architect living in the Barolo-Rotwang Tower, obsessed with fusing human consciousness with the city's machinery; secondary antagonist and creator of the Watcher automata (NPC in `src/entities/Varga.tsx`, level 7).
- **MOLOCH-DEL-PLATA** (the Heart of Furiápolis): final boss — a colossal armillary sphere of bronze, steel and liquid crystal, suspended under Babel's Dome, with 3 phases (`src/entities/BossMoloch.tsx`, `MolochPhase1/2/3.tsx`).
- **Factions:** the Tuners' Guild (neutral), the Steam Shifts (workers, abysmal/portuary strata) and the Crystal Board (elite, civic/celeste strata).
- **Mechanical bestiary** (enemies are systems to evade, blind or desync — there is no armed combat): **Watcher Automaton** (patrols with a stroboscopic vision cone; `WatcherAutomaton.tsx`), **Rail Hound** (fast rail drone, braked with 0 Hz or inverted phase; `RailHound.tsx`), **Searchlight Turret** (wall-fixed sweeping beam that drains stability; `SearchlightTurret.tsx`), **Spark Swarm** (plasma anomaly chasing high-frequency sources; `SparkSwarm.tsx`).

## Game mode

- **Camera:** dynamic third-person orbital camera (mouse / right stick; [SPEC 06 §2](./docs/spec/06-personaje-camara-input.md)).
- **Controls** (from `src/core/config/input.config.ts`; full in-game map in the Keymap overlay):
  - Move `W A S D` / arrows · Run `Shift` (hold) · Jump `Space`
  - **Absorb** frequency `LMB` (hold, aim at an active emitter) · **Inject** into a receiver `RMB`
  - **Invert phase** `Q` (reverses the effect: up↔down, attract↔repel) · **Discard sample** `X`
  - **Resonance Pulse** `R` (hold): shockwave that stuns nearby automata (5 s) and dissipates dense fog (8 s), at the cost of 25 % Harmonic Stability
  - **Schematic Vision** `V`: expressionist black-and-white architectural-plan render that reveals hidden cables, in-wall pipes and automata vision cones
  - Interact `E` · Pause `Esc` · Gamepad: standard Xbox layout (LT absorb / RT inject / LB invert / RB pulse / L3 vision)
- **Interaction system — the Tuning Fork:** 3 memory slots; each slot stores a *sample* `(Hz, phase, band)` captured from an emitter. Frequency bands have color/audio codes: **Low 10–25 Hz (amber, heavy machinery)**, **Medium 30–60 Hz (cyan, precision/clockwork)**, **High 70–120 Hz (crimson/violet, coils and force fields)**. Receptors (gates, platforms, reflectors) change state when a compatible sample is injected ([SPEC 03](./docs/spec/03-sistema-frecuencias-diapason.md)).
- **Health & progression:** no numeric health bar — **Harmonic Stability** (internal 0–100) degrades with damage volumes, detection beams and desync zones; its decay shows as post-processing (chromatic aberration) and faster audio heartbeat. Calibration Stations restore it and save. Puzzle steps **latch** (never regress after death; stored in `puzzlesSolved`).
- **Persistence:** localStorage save with per-level checkpoints ([SPEC 05](./docs/spec/05-estabilidad-progreso.md)).
- **Audio:** fully procedural Web Audio synthesis driven by the exact Hz values of nearby objects — puzzles can be solved by ear as well as visually ([SPEC 12](./docs/spec/12-audio-procedural.md)).

## Labels

GitHub labels used by this repository (`gh label list`):

| Label | Meaning |
| --- | --- |
| `bug` | Something isn't working |
| `documentation` | Improvements or additions to documentation |
| `debt` | Technical debt (no official description set on GitHub) |
| `enhancement` | New feature or request |
| `epic` | Stage-level deliverable of the 20-stage plan |
| `future` | Deferred work (no official description set on GitHub) |
| `good first issue` | Good for newcomers |
| `help wanted` | Extra attention is needed |
| `question` | Further information is requested |
| `wontfix` | This will not be worked on |
| `duplicate` | This issue or pull request already exists |
| `invalid` | This doesn't seem right |
| `accessibility` | Barrier affecting people with disabilities |
| `size:S` | One short session |
| `size:M` | Two to three sessions |
| `size:L` | Four to six sessions |
| `milestone:M1` | Playable slice (Level 1) |
| `milestone:M2` | Stealth slice |
| `milestone:M3` | Full campaign |
| `milestone:M4` | Release 0.9 |

## Installation

Requirements: **Node ≥ 20.19** and npm.

```bash
git clone https://github.com/juliangt/furiapolis.git
cd furiapolis
npm install
npm run dev        # http://localhost:5173
```

Assets: Blender exports live in `public/models/` (kit, per-level, boss, enemies, characters). After touching assets run `npm run assets:verify`; `npm run assets` regenerates only the `test.*` fixtures.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server (http://localhost:5173) |
| `npm run typecheck` | `tsc -b` (strict project build check) |
| `npm run lint` | ESLint (flat config) |
| `npm run test` | Vitest unit test run (`test:watch` for watch mode) |
| `npm run build` | `tsc -b` + production build |
| `npm run format` | Prettier (write) |
| `npm run assets` | Regenerates the `test.*` asset fixtures |
| `npm run assets:verify` | Loads every `.glb` with the game's GLTFLoader (Draco included), checks budgets and registry ↔ disk consistency |

Before finishing any change, run the full gate: `npm run typecheck && npm run lint && npm run test && npm run build`.

## Architecture

The layered dependency invariant (enforced by convention, documented in [`AGENTS.md`](./AGENTS.md)):

```text
core/config ← core/events ← core/store ← { assets-pipeline, entities, scene, ui }
```

- `core/config/` — every tunable as pure data (player, input, camera, physics, frequency, balance, levels, quality, assets…)
- `core/events/` — typed event bus (`GameEventMap`); the only cross-cutting channel
- `core/store/` — Zustand stores (game, tool, harmony, balance, save, checkpoint…)
- `core/i18n/` — Spanish string catalog + `t()`; no player-facing literals elsewhere
- `entities/` — interactive entities extending `InteractiveNode` / `BaseActor` (Kael, automata, boss, stations, volumes…)
- `assets-pipeline/` — asset registry; models are consumed only via `<BlenderAsset asset="id" />`
- `scene/` — R3F composition: Experience, post-processing, level manifests in `scene/levels/level-01..08`
- `ui/` — HUD, menus, overlays (never imports `scene/`, and vice versa)

Read these before contributing:

- [`AGENTS.md`](./AGENTS.md) — mandatory rules for AI agents and humans (frame-loop rules, asset registration, testing policy, commit workflow)
- [`docs/gdd_furiapolis.md`](./docs/gdd_furiapolis.md) — the Game Design Document (design source of truth)
- [`docs/spec/README.md`](./docs/spec/README.md) — the development specification: 13 documents mapping the GDD to verifiable requirements (`RF-xxx` / `RNF-xxx`) with acceptance criteria and implementation status
- [`docs/plan/README.md`](./docs/plan/README.md) — the 20-stage development plan (E01–E20)
- [`docs/blender/README.md`](./docs/blender/README.md) — the 20-piece modular kit and per-level asset checklists

## Roadmap

The plan (E01–E20, plus interleaved E07b–E07e) runs toward four milestones:

- **M1 — playable slice (Level 1):** asset conventions, character controller + orbital camera, Tuning Fork frequency system, Schematic Vision, stability/save, 20-piece modular kit, Level 1 + level physics and the rigged Kael character. *(Core stages closed; remaining M1 items in progress.)*
- **M2 — stealth slice:** Watcher automaton + stealth v1, narrative system, searchlight turrets, Level 5.
- **M3 — full campaign:** Levels 2–7, MOLOCH-DEL-PLATA boss (3 phases), Level 8 and the 3 multiple endings.
- **M4 — release 0.9:** full procedural audio, complete HUD/UI + accessibility, optimization, QA (3 external playtests) and release.

Per-stage status, dependencies and linked issues/PRs: [docs/plan/README.md](./docs/plan/README.md). Requirement-level implementation status: [SPEC 01](./docs/spec/01-requisitos-funcionales.md).

## Contributing

- Issues and all code/docs in **English**; player-facing strings in Spanish via the i18n catalog only.
- Features go through the workflow in [`AGENTS.md`](./AGENTS.md): plan first, small sequential phases, Conventional Commits pushed per phase, review + integration-test subagents, then a PR that closes its issue (no squash merge).
- Every deliverable ships with unit tests (Vitest); run the full verification gate before finishing.
- Labels, sizes and milestones: see [Labels](#labels) above.

## License

No license file is present in the repository yet — licensing is **TBD** (all rights reserved by default until a license is added).
