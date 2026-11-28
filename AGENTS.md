# AGENTS.md — Mandatory rules for AI agents

3D browser game: React 19 + TS strict + R3F v9 + Rapier + Zustand. Architecture & conventions: `README.md`. Requirements: `docs/spec/`.

## Strict rules

1. **No `useState` inside `useFrame`** (it re-renders every frame). Mutate refs/three.js objects in the frame; persistent state in Zustand stores (`core/store/`).
2. **New interactive entities extend `InteractiveNode` or `BaseActor`** (`src/entities/`). No genre logic in the base entities.
   ⚠️ `SyncableEntity` (frequency interface, spec 03) does NOT exist yet — if a task needs it, create it in `src/entities/` first, then update this rule.
3. **Register assets BEFORE instantiating**: entry in `src/assets-pipeline/registry.ts`, consume only via `<BlenderAsset asset="id" />` / `useBlenderModel`. Never loose paths or direct `useGLTF`.
4. **Code, comments, docs and commits in English.** Player-facing content is Spanish via the i18n layer.
   ✅ The i18n layer now exists: `core/i18n/` (`t(key, params)` + `es-AR` dictionary, RF-109). Never hardcode player-facing strings in `ui/`, `scene/` or level data — add them to the catalog. A guard test (`src/core/i18n/catalog.test.ts`) fails on Spanish literals outside it; dev-only files (e.g. `DebugPanel`) are in its documented allowlist. Legacy interim rule (centralizing strings in `core/config/`) is superseded — config label tables now pull from the catalog.
   ✅ **Exemption (decision #136):** design documentation — `docs/gdd_furiapolis.md`, `docs/spec/`, `docs/plan/` and `docs/README.md` — stays in **Spanish**. Code comments, commits, issues and PR text remain English; do not mix languages inside a single document.

5. **Every deliverable ships with tests.** New logic (stores, systems, entities, config, scene math, i18n) must include unit tests covering its acceptance criteria and edge cases; bug fixes must include a regression test that fails without the fix. Purely visual/R3F wiring that cannot be unit-tested must have its testable math/logic extracted (see `scene/*Math.ts` pattern) and tested. Coverage must not regress: run `npx vitest run --coverage` when touching tested modules and keep new code at ≥90% statements. Exceptions (thin React components, asset loaders) must be justified in the PR.
   ℹ️ Note (decision #140): the ≥90% figure is a **review guideline**, not a configured gate — `vite.config.ts` sets no `coverage.thresholds`. It is still enforced by review on every PR that touches tested modules.

## Dependency invariant

`core/config ← core/events ← core/store ← { assets-pipeline, entities, scene, ui }`
`core/` never imports upward; cross-cutting comms only via event bus (`GameEventMap`) or stores; `scene/` composes (params in `core/config/`); `ui/` ↔ `scene/` never import each other.

## Feature workflow (PRs)

1. **Plan first**: every feature starts with a plan broken into small, deliverable phases. No code before the plan is defined. Issues must be written in **English**.
2. **Execute phases sequentially, one subagent per phase** — a phase starts only when the previous one is done. Each completed phase is committed with **Conventional Commits** (`feat:`, `fix:`, `chore:`, …) and pushed to the remote immediately after committing (`git push`). The same applies when working on an issue split into small deliverables: **commit and push at the end of each deliverable**.
3. **Review subagent**: after all phases, a subagent verifies the delivered work matches the plan and applies the necessary corrections.
4. **Integration-test subagent**: next, a subagent runs the integration tests and fixes any failures.
5. **Only then open the PR**, describing everything that was done. Merge preserving all commits individually (**no squash**). The PR description must include a closing keyword referencing the issue it resolves (e.g. `Closes #42`) so the issue closes automatically when the PR is merged.

## Before finishing

`npm run typecheck && npm run lint && npm run test && npm run build` · if assets touched: `npm run assets:verify` · if visual: `npm run dev`, check console at http://localhost:5173.
