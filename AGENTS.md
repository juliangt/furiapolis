# AGENTS.md — Strict rules for AI agents

FURIAPOLIS: 3D browser game (React 19 + TypeScript strict + R3F v9 + Rapier + Zustand).
This file defines **mandatory** rules. When in doubt, check `README.md` (architecture) and `docs/spec/` (requirements).

## Strict system rules

1. **No `useState` inside `useFrame`.** `useFrame` runs at 60+ fps: a setState there causes a re-render per frame and kills performance. Mutate refs / three.js objects imperatively inside the frame; persistent state lives in Zustand stores (`core/store/`), never in per-frame React state.

2. **Every new interactive entity extends the base entities** (`src/entities/`): `InteractiveNode` for hover/activation via the event bus (`interaction:*`), `BaseActor` for physics body + per-frame behavior (`onTick`). No genre/game logic inside the base entities.
   > ⚠️ PENDING: the spec (`docs/spec/03-sistema-frecuencias-diapason.md`) will define a frequency interface (`SyncableEntity`) that does **not** exist in the code yet. If a task requires it, create it first in `src/entities/` following the existing patterns, then update this rule.

3. **Every asset is registered BEFORE being instantiated.** New `.glb`/texture → entry in `src/assets-pipeline/registry.ts` (stable id + path) → consumed only via `<BlenderAsset asset="id" />` or `useBlenderModel`. **Never** loose paths or direct `useGLTF`. After adding assets: `npm run assets:verify`.

4. **All code and documentation in English.** Identifiers, comments, commit messages, and every documentation file (README, `docs/`) are written in English. Player-facing game content (UI strings, narrative) is in **Spanish** but is **never hardcoded in components** — it must go through the translation layer (i18n).
   > ⚠️ PENDING: the i18n layer does not exist yet; current UI strings are hardcoded Spanish (`HUD.tsx`, `DebugPanel.tsx`, config labels) and must migrate to it. Until the layer exists in `src/` (e.g. `src/i18n/`), do not add NEW hardcoded player-facing strings — centralize them in `core/config/` as an interim measure.

## Dependency rules (prevent coupling)

```text
core/config ← core/events ← core/store ← { assets-pipeline, entities, scene, ui }
```

- `core/` **never** imports from upper layers. It is pure logic, no Three.js/React.
- `scene/` composes; it does not decide. Tunable parameters live in `core/config/`.
- Cross-cutting communication travels through the **event bus** (`core/events`, `GameEventMap`) or **stores** — never direct references between subsystems.
- `ui/` only talks to stores and its own CSS. The scene does not import UI and vice versa.

## Conventions

- English for code, comments, and documentation; Spanish game content exclusively through the i18n layer (see rule 4).
- Imports with the `@/` alias → `src/`; barrel files (`index.ts`) per module.
- Config-driven: do not hardcode tunable values (camera, lights, physics, quality) outside `core/config/`.
- New event → entry in `GameEventMap` (`core/events/game-events.ts`); typed emit/subscribe.
- New camera mode → entry in `CAMERA_CONFIG.modes`; `CameraRig` stays untouched.

## Mandatory verification before finishing a task

```bash
npm run typecheck    # tsc -b
npm run lint         # eslint .
npm run build        # typecheck + production build
```

If the task touched assets: add `npm run assets:verify`. If the change is visual/scene-related: run `npm run dev` and check at http://localhost:5173 that the scene loads without console errors.
