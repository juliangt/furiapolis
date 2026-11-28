# Issue #101 — GDD / spec vs implementation: gap report

> Deliverable of **Phase 1** of [#101](https://github.com/juliangt/furiapolis/issues/101).
> Baseline: `main` at `76045d9` (2026-11-26). Gate on the baseline: `typecheck`, `lint`,
> 1527 tests / 132 files and `build` all green; statement coverage 95.2 %, branches 90.3 %.
> Method: every spec (01–13) and the GDD were read in full and compared against the code
> (configs, stores, systems, entities, level data, i18n catalog). Each finding below was
> confirmed by opening the cited code; nothing is inferred from file or function names.
> "Verified OK" lists what matched, so the coverage of each document is explicit.

## 1. Summary

| Class | Meaning | Count |
| --- | --- | --- |
| `CODE-GAP` | the implementation contradicts a spec/GDD requirement that is still valid design | 8 |
| `MISSING` | specified, not implemented | 14 |
| `JUDGMENT` | the doc and the code disagree and the owner must pick a side | 8 |
| `DOC-GAP` | the documentation is outdated; code is the better design | ~90 statements across 17 documents (§4) |
| other | 1 chore (stale code comments), 1 optional | 2 |

By severity: **1 critical**, 3 high, 12 medium, 17 low.

Classes follow the issue: `CODE-GAP` / actionable `MISSING` get one correction issue each
(§2, column *Issue*); `DOC-GAP` statements are collected for the single final docs PR (§4);
`JUDGMENT` items are listed in §3 with a recommendation and need an owner decision.

## 2. Actionable gaps

### Critical

**G-01 — A real playthrough never plays an ending (7 valves, 8 decisions).**
The campaign has 7 Balance Valves (N1–N7, `decisionIndex` 0–6 in `level-01…07.data.ts`); N8 has
none and no balance code. `endingStore.beginEnding()` needs 8 decisions
(`core/systems/balance.ts:85`, `core/store/endingStore.ts:47-54`) and returns silently otherwise.
`boss:defeated` only emits an event (`core/store/bossStore.ts:222`); the only recorder of a
decision is the valve overlay (`core/store/balanceUiStore.ts:66`). The full-campaign test
fabricates decision 8 by calling the store directly (`campaignFullRun.test.ts:158-169`).
Docs: GDD §5.4 "8 veces en total", GDD §9, SPEC 05 §4.1, SPEC 09 N8 ("no valve").
Fix: add the 8th decision in N8 (recommended: a final valve at Vance's "último ofrecimiento",
before the arena) **or** derive it from the boss outcome and change the rule to 7 + boss.
The summary screen itself says "Las ocho vueltas de la válvula maestra" (`es-AR.ts:396`).
*Class:* CODE-GAP · *Issue:* #112

### High

**G-02 — Boss Phase 2 has no dome reflectors; the substitute hold is probably unfeasible.**
GDD §8 and SPEC 08 §3 require blinding the 3 Watchers by injecting into 2 reused dome
reflectors. None exist (`rg -i "reflector|searchlight"` over `level-08/` and
`MolochPhase2.tsx` → 0). Instead the phase opens when all 3 Watchers are simultaneously
stunned for a continuous 10 s (`boss.config.ts:244`, `bossStore.ts:136-147`). A pulse stuns
5 s in a 10 m radius and costs 25 Stability (`frequency.config.ts:156-168`); the Watchers sit
120° apart on ring C (r 21.5 m → 37 m apart), so the hold needs ≥ 3 chained pulses (≥ 75
Stability) after luring all three into one 10 m circle while they drain 15/s. Only unit tests
cover it; it was never played. *Class:* MISSING · *Issue:* #129

**G-03 — The N4 garrison is shaped by the wrong Balanza decision.**
`balanceEffectsForLevel(decisions, levelIndex)` reads slot `levelIndex − 2` with a 1-based
index (`core/systems/balance.ts:106-118`, proven by `balance.test.ts:124-153`). `Garrison04`
passes `3` → slot 1 = decision #2 (end of N2), justified by a wrong "0-based" comment
(`Garrison04.tsx:33-34`, `level-04.data.ts:453`). Every other call site is right
(N2→2, N3→3, N5→5, N6→6). *Class:* CODE-GAP (bug) · *Issue:* #113

**G-04 — Inverted gravity is not implemented.**
`inverted: true` zones resolve to a 0.3× "strong low gravity" fallback
(`core/config/gravity.config.ts:34-40`, `core/systems/gravityZones.ts:72-78`); the fallback is
used by N7's PUZ-07-B (`level-07.data.ts:213`) and the boss F3 pulse (`MolochPhase3.tsx:116,123`).
GDD §6 N7 asks for fields "que invierten o reducen la gravedad"; SPEC 09 PUZ-07-B is "un tramo
de gravedad invertida para caminar bajo una pasarela". The deviation is plan-approved (the camera
has no roll). *Class:* JUDGMENT — implement real inversion or update GDD N7 + SPEC 09.
Recommendation: docs update for v1. *Issue:* #132 (decision)

### Medium

**G-05 — The Vigía shriek lock blocks only injection.** GDD §7.1 and RF-008: "5 s sin
absorber/inyectar/pulso". Only `InjectSystem.tsx:148-149` consults `isLocked`; `AbsorbSystem`,
`PulseSystem`, `core/systems/absorb.ts` and `pulse.ts` never do. *Class:* CODE-GAP · *Issue:* #114

**G-06 — The Resonance Pulse does not affect the Turret (spec: freezes 8 s) or the Spark Swarm
(spec: stunned 5 s).** `rg "pulse:released" src/entities src/core/systems` → only
`WatcherAutomaton.tsx:204`. SPEC 07 §5 table; GDD §5.1 "paraliza … a los autómatas cercanos".
*Class:* CODE-GAP · *Issue:* #115

**G-07 — N8 is missing its 2 Searchlight Turrets (dome access) and its 2 Phase-2 Spark Swarms.**
SPEC 07 §3 "Colocación", §4, §5 table; SPEC 09 matrix marks both ● for N8; GDD §7.4 "(Niveles 7
y 8)". No turret or swarm in `level-08/`, `AccessScene.tsx` or `MolochPhase2.tsx`. *Class:*
MISSING · *Issue:* #130 (or doc update, same decision as G-02)

**G-08 — 6 of the 8 architectural landmarks do not exist as assets.** Only `landmark.obelisco`
and `landmark.babel-dome` are registered (`assets-pipeline/registry.ts:814-826`). Missing:
`landmark.kavanagh-moloch`, `landmark.barolo-rotwang`, `landmark.usina`,
`landmark.palacio-aguas`, `landmark.molino-aereo`, `landmark.teatro-colon`. The Confitería
interlude shows a text card (`ui/InterludeOverlay.tsx:5-8`); N4 carries `HITO_04_PENDING`.
SPEC 09 hitos table (RF-086, P1). Needs Blender authoring. *Class:* MISSING (art) · *Issue:* #131

**G-09 — Levels N3, N4, N5 and N6 have no story beats.** Four mandatory beats are absent
(SPEC 10 §3): N3 Steam Shifts recognise Kael; N4 Vance offers the express elevators (also GDD
§4.3); N5 Junta deploys reflectors; N6 Clara on the Teatro. No `STORY_BEATS` export in
`level-03…06.data.ts`; `setStoryLevel` is called only for N1, N2, N7, N8. *Class:* MISSING ·
*Issue:* #125

**G-10 — 43 catalog strings ship with a visible `[PLACEHOLDER]` prefix:** all N7 Varga lines,
all N8 Vance/Clara lines, the 3 ending title cards and subtitles, 18 credits lines and the
post-credits subtitle (`core/i18n/es-AR.ts:161-194, 388-426`). *Class:* MISSING (writing) ·
*Issue:* #126

**G-11 — Stability-driven shadow elongation is not implemented** (GDD §5.3 lists it as one of
three feedback channels; SPEC 05 §1.2 "sin implementar"; RF-030 says the E08 option was dropped
for render budget and to re-evaluate at E13 — closed without it). `rg -i
"shadow.*(elongat|lengthen|stretch|tilt|stability)"` over `src` → 0. *Class:* MISSING /
JUDGMENT — implement the key-light tilt or remove it from the GDD and RF-030. *Issue:* #133

**G-12 — Schematic Vision accessibility is missing:** per-reveal-layer on/off toggles (RF-022)
and "reducir parpadeo" (SPEC 04 §4, "Pendiente E19" — E19 is closed). No such setting in
`settingsStore.ts`, `visionStore.ts`, `SettingsScreen.tsx`. *Class:* MISSING · *Issue:* #124

**G-13 — The level-data validator never runs on N6, N7 and N8.** The only test calling
`validateLevelData` is `core/levels/levelDataValidator.test.ts`, which imports `level-01…05`
data. RF-139 / RNF-014 ("los tests fallan si un nivel incumple una regla") is unmet for three
levels. *Class:* CODE-GAP · *Issue:* #116

**G-14 — The Ten-Hour Clock is absent from the game.** GDD §1 (the city is "regido por el Reloj
de Diez Horas"), §6 ("la campaña cubre un ciclo completo"), §3 (the Obelisco is its axis), §9
(the Mediador ending recalibrates it). The only traces are the F3 phase name and a placeholder
ending line. *Class:* MISSING — needs a design decision (diegetic clock value per level + a
plate/HUD progression) or a softer GDD. *Issue:* #134 (decision)

**G-15 — N3 ships one Rail Hound; SPEC 07 §5 and SPEC 09 say two** ("tutorial de 0 Hz + amenaza
real"). Single def `LEVEL_03_HOUND`, mounted once (`Level03.tsx:172`). *Class:* JUDGMENT ·
*Issue:* #135

**G-16 — Documentation language vs `AGENTS.md` rule 4.** Rule 4 requires docs in English; the
GDD, the 13 specs and the plan are Spanish (SPEC 02 §6 calls it an open discrepancy).
*Class:* JUDGMENT. Recommendation: exempt design docs in `AGENTS.md`. *Issue:* #136 (decision)

### Low

| ID | Class | Finding | Evidence | Issue |
| --- | --- | --- | --- | --- |
| G-17 | CODE-GAP | The cone drawn in Vision is not the detection volume (RF-065, SPEC 04 AC "±5 %"). Detection is a spherical cap (slant ≤ 20 m); the drawing is a flat cone 20 m long with an 11.55 m rim (rim slant 23.09 m → ≈15 % overstatement at the rim). Same for light foci. | `core/systems/detection.ts:40-56`; `scene/vision/WatcherCones.tsx:80-90`, `RevealCone.tsx:32-44` | #117 |
| G-18 | CODE-GAP | Turret and Spark Swarm do not reset on player death (SPEC 07 §0 "todos los enemigos vuelven a patrulla"). | `rg "player:died" src/entities` → Watcher, RailHound, Player only | #118 |
| G-19 | MISSING | N1 has no inactive decorative Rail Hound (SPEC 07 table "0 (1 decorativo)"). | no `railhound` in `scene/levels/level-01/`; asset exists at `registry.ts:504` | #120 |
| G-20 | MISSING | Pulse effect ④ "revela 1.5 s el contorno de mecanismos interactuables" (SPEC 03 §3.4). | listeners of `pulse:released`: anim, watcher, damage, fog, reticle, audio — no reveal | #121 |
| G-21 | CODE-GAP | Debug button/panel render in production; the scaffold HUD frame (brand, phase, quality, camera-mode buttons) was not replaced (SPEC 11 §0, §2). | `ui/HUD.tsx:62-66, 195-202` (no DEV guard) | #119 |
| G-22 | MISSING (P2) | Loading screen shows no level name / cota (RF-085). | `ui/LoadingScreen.tsx:64-85` | #122 |
| G-23 | MISSING | No "Visión Esquemática" state label (SPEC 11 §2). | `ui/Reticle.tsx` | #123 |
| G-24 | MISSING | Vision: fog dot-hatch + clean pulse area (RF-024 part), technical-grid background, 55° FOV (P2). | no code in `scene/vision`, `PostFX.tsx`; `camera.config.ts:83` comment only | #128 |
| G-25 | MISSING | No `civico` / `celeste` post-processing presets; N5–N8 reuse `portuario`. | `postfx.config.ts:30, 36`; `levels.config.ts:390, 449, 508, 560` | #127 |
| G-26 | JUDGMENT | Celeste atmosphere: GDD "luz dorada y blanca cegadora"; N7 is a dark navy void, N8 a cold storm. | `levels.config.ts:481, 538` | #137 |
| G-27 | MISSING | The three factions are never named in game text (GDD §4). | `rg -c` over `es-AR.ts`: 0 / 0 / 0 | #125 (covered by G-09) |
| G-28 | JUDGMENT | Drawbridges with a closed/opening/open animation are not implemented (RF-055 "parcial"). | no component in `scene/`, `entities/` | #138 |
| G-29 | optional | Kael's visor does not flip down when Vision activates (GDD §4.1, §5.2; SPEC 06 "Opcional"). | no `VisorMonocle` handling in `KaelModel.tsx` | — (optional, no issue) |
| G-30 | JUDGMENT | Ending scenes last 32–34 s; SPEC 10 §4 says 60–90 s. | `core/config/endings.config.ts:70, 128, 185` | #139 |
| G-31 | DOC-GAP | Construction rules 4 (cotas), 5 (hazard distance) and 7 (repeaters) are convention-only; rule 6 (≥ 2 stations) is validator-enforced. | `levelDataValidator.ts:467` | docs PR |
| G-32 | chore | Stale code comments in `levels.config.ts` ("holds ONLY level-01", "N8 stays pending", "GRAYBOX ONLY") and `balanceStore.ts:73-78`. | `levels.config.ts:8-10, 465-466, 523-525` | #141 |
| G-33 | JUDGMENT | `AGENTS.md` rule 5 demands ≥ 90 % statements but no threshold is configured. | `vite.config.ts` (no `coverage` block) | #140 |

## 3. Decisions needed from the owner

1. **G-01** — where does the 8th decision come from? (recommended: a final valve in N8)
2. **G-04** — real inverted gravity, or keep the 0.3× fallback and update the GDD?
3. **G-02 / G-07** — implement the dome reflectors, the access turrets and the F2 swarms, or
   trim SPEC 07/08/09 + GDD §7/§8 to what the arena ships?
4. **G-11** — implement shadow elongation, or drop it from GDD §5.3 / RF-030?
5. **G-14** — build a diegetic Ten-Hour Clock, or soften the GDD framing?
6. **G-15** — second hound in N3, or spec updated to one?
7. **G-16** — English for design docs, or an exemption in `AGENTS.md`?
8. **G-30, G-26, G-28, G-33** — smaller calls; recommendations in §2.

## 4. DOC-GAP — outdated statements (for the final docs PR)

| Document | Statements to update |
| --- | --- |
| `docs/gdd_furiapolis.md` | §2 strata ranges (N4 sits at +25 m, outside "Portuario −20…+15"); §5.1 key hints (Pulse `R`/`RB`, Invert `Q`/`LB`); §5.2 Vision on `V` only; §6 N6 "cuatro resonadores" → three; §6 N8 title vs in-game "La Arena del Corazón"; §6 N7 inverted gravity (G-04); §7 swarm "Niveles 7 y 8" (G-07); §8 ring diameters (below); §5.3 shadows (G-11). |
| `docs/spec/01-requisitos-funcionales.md` | Header "estado tras E07"; 15 rows still `pendiente` (RF-040, 042, 053, 062, 070–074, 086, 089, 092, 111, 116) and ~20 `parcial` notes whose missing part has shipped (RF-006, 014, 016, 017, 019, 041, 044, 050, 051, 061, 066, 080, 082, 107, 113, 121, 124); RF-008 and RF-022 must flip from "parcial" to the real gaps G-05 / G-12. |
| `docs/spec/02-requisitos-tecnicos.md` | Header; RNF-005 numbers; RNF-007/011 "E19" notes; RNF-013 "324 tests / 26 files" (1527 / 132); RNF-014; §2.1 module table (levels "solo level-01", enemies/story/boss "pendiente", audio "v0", 9 of 44 systems, missing `core/levels`, `core/time`, 9 config files); §2.2 "9 stores" (21); §2.3 runtimes; §2.4 "Previstos, aún sin emitir" (70 channels); §2.5 entity statuses; §2.6 "Sin división de código por nivel"; dev-scene table (5 of ~20 rooms); §4 schema (`storyBeatsFired`, `subtitleSize`, volumes) + "mientras solo exista el nivel 1". |
| `docs/spec/03-…diapason.md` | §0 pulse "parcial"; §4 items 4–5 and §7 case 9 "(RF-057, pendiente)"; N5 interlude "stub pendiente"; "solo N3 acepta 0 Hz" (N4 too). |
| `docs/spec/04-…esquematica.md` | §0 fog hatch / perf budget rows; mark the layer toggles as the real gap (G-12). |
| `docs/spec/05-…estabilidad-progreso.md` | §0 table (station "placeholder", garrisons "sin consumidor", endings "lógica pura"); watcher cone "solo configuración"; damage table lacks `heat-wave` and `boss-laser`; "hoy no se persiste" (reduce aberration); station "placeholder, sin collider" / "Pendiente: prompt"; "Cuando existan…" save triggers; "mientras solo exista el nivel 1"; "Vigías y torretas esperan a E09/E13"; N4 hierro example "3 Vigías" (clamped to 2). |
| `docs/spec/07-enemigos.md` | Header "v1.4 … resto E11–E16"; config "(pendiente, E09)"; N4 turret "placeholder inerte"; §6 example "Hierro → 5 Vigías, 4 torretas" (impossible: clamps); §3 table "hasta nueva inyección" vs permanent freeze; N7 watchers ×2 vs 3. |
| `docs/spec/08-jefe-final.md` | "Implementación: ninguna"; ring Ø 18/26/34/42 → outer Ø 18/32/46/60 (3 m bands, 4 m gaps kept, `boss.config.ts:382-387`); tilt "oscilación de 8 s" → one 8 s cycle every 16 s. |
| `docs/spec/09-niveles.md` | Header + §0 table (N5/N7/N8 "pendiente"; "PUZ-05-A..C y Válvula #5 pendientes" — the tram `PUZ-05-C` is mounted, `level-05.data.ts:307-403`); "fin de la demo manifiesta hasta N7/N8" ×3; interlude "Implementado el de N2" (N5 too); N1 signs "pendiente de migrar"; N4 turret "placeholder inerte"; N7 "Vigía ×2" vs 3; N6 stratum "mapeado a `colosal`" (now `civico`); `prop.n1.turntable` "no se usa" (used at `level-01.data.ts:123`). |
| `docs/spec/10-narrativa-finales.md` | §0 table (Kael "cápsula", Varga/MOLOCH "pendiente", endings "pendientes"); "beats de N1 jugables"; N5 interlude "stub"; mark N3–N6 beats as pending until G-09. |
| `docs/spec/11-ui-hud.md` | §0 HUD frame "se sustituye en E19"; "Capa de textos: pendiente"; reticle "sin etiqueta de Hz" (it has one: `Reticle.tsx:100-102`); §6 "Estado previo" history. |
| `docs/spec/12-audio-procedural.md` | Header "motor v0 … el resto llega en E18" vs §0 (complete); "la pantalla de ajustes es E19". |
| `docs/spec/13-…peligros.md` | Header "a E07"; §0 rows 4, 6, 7, 9; §4 kinds; §5.1 "Pendiente: gobernar el ciclo por el receptor"; §8 "provisional hasta E07e"; §12 "Interino de la regla 7 (i18n pendiente)"; §15 RF-134/135/137/139 statuses. |
| `docs/spec/README.md` | "Alineada con el código entregado en E01–E07"; §2 map ("pendiente (E09+)", "N1 en graybox"); D-04 and D-17 still "propuesta a validar" (validated); D-08 wording. |
| `docs/plan/README.md` | §2 table: all 20 epics #2–#21 are CLOSED but E07c–E17 read "por empezar" and E18–E20 partial; missing PR links; header "Siguiente etapa: E07b/E07c…". |
| `docs/plan/etapa-*.md` (12 files) | Status headers stale: 07c, 07e, 08 "en curso"; 09, 10, 12, 13, 16, 17, 20 "por empezar"; 18, 19 "parcial". |
| `docs/README.md` | Status line "E01–E07 implementadas … Siguiente etapa: E07b"; "22 de 75 registrados" (the registry now holds 68 real asset ids). |
| `README.md` | Line 59 ("those 8 decisions") vs line 78 (7 valves) — follows G-01. |
| `AGENTS.md` | Rule 5's "≥ 90 %" is not enforced (G-33); rule 2's `SyncableEntity` note is still accurate. |
| `docs/plan/issue-101-gap-report.md` | This report: fill the *Issue* column and the class of each `JUDGMENT` row once decided. |

## 5. Verified OK (coverage)

- **GDD §5–§10 mechanics:** bands and colours, the 4 Diapasón operations and every number
  (12 m, 0.8 s, 6°, 0.3 s, 0.5 s, 25 / 10 m / 5 s / 8 s / 2 s), 3 slots with N2/N5 unlocks,
  discard, the three-endings rule (4/4, ≥5, ≥5), balance matrix values verbatim, damage table,
  feedback tiers (0 / 1/3 / 2/3 / 1; 0.3 / 0.8 / 1.5 px; 60→90→130→170 bpm), 20-piece kit,
  `InstancedMesh` (13 files), per-stratum `FogExp2`, rain in N3.
- **SPEC 03 / 06 / 12:** all tunables match their configs exactly; targeting (LOS, Kael-centred
  range, single target); input map verbatim incl. `1/2/3` + wheel + gamepad, `H` keymap;
  movement and camera numbers; gravity-zone transition 0.5 s; audio synthesis multipliers,
  heartbeat, 4 strata presets, 13 stings, 24-voice budget.
- **SPEC 05 / 09 / 13:** stations ≥ 2 in every level (validator-enforced), valves in N1–N7, N1
  hazards, save-write triggers (calibration, latch, balance, level entry, interlude, settings),
  interludes N2 + N5, all puzzle ids, N5 (4 watchers / 3 turrets / tram), N6 (3 resonators),
  N7 (4 swarms, 3 rods/steps, Varga NPC), N8 (2 stations, access scene, 3 phases, marks,
  backlash), controller/carrier/clock numbers, 20 kit proxies, invariant and asset-loading rules.
- **SPEC 04 / 07 / 08 / 10 / 11:** vision palette and thresholds, watcher FSM numbers, hound /
  turret / swarm numbers, F1 and F3 beats, per-phase retry anchors, narrative engine, subtitles,
  settings persistence, pause/menu/focus navigation, i18n catalog + guard test.

## 6. Not verified in this audit

- Real-hardware 60 FPS (RNF-001), by-ear puzzle solving (RF-110), per-level target durations
  (RF-089) and the external playtests (RF-081, #92).
- Kael's on-model look (coat, boots, visor) and the rendered strata atmosphere — only config
  values were checked.
- Feasibility of the Phase-2 watcher hold (G-02) was derived from the numbers, not played.

---

## 7. Resolución de las decisiones (registro del issue #145)

La viva voz de cada decisión está en el issue enlazado; este registro fija cómo se aplicó
a los documentos (PR final de docs del #145). Todos los issues se resolvieron salvo #133.

| Gap | Issue | Decisión del owner | Aplicación en docs |
| --- | --- | --- | --- |
| G-01 | [#112](https://github.com/juliangt/furiapolis/issues/112) (cerrada) | 8ª decisión: una válvula final en N8, siempre armada, antes de la arena | GDD §5.4/§9, SPEC 05 §4.1, SPEC 09 §N8 y README la describen ya implementada (PR #152) |
| G-02 / G-07 | [#129](https://github.com/juliangt/furiapolis/issues/129) / [#130](https://github.com/juliangt/furiapolis/issues/130) (cerradas) | Implementar reflectores de cúpula + torretas de acceso y enjambres de F2 | SPEC 08 §3 y SPEC 07 §3/§4 describen el estado implementado |
| G-03 | [#113](https://github.com/juliangt/furiapolis/issues/113) (cerrada) | Bug corregido (la guarnición de N4 lee la decisión 3) | SPEC 05 §4.2 y SPEC 09 §N4 actualizados |
| G-04 | [#132](https://github.com/juliangt/furiapolis/issues/132) (cerrada) | Opción B: **inversión real** (PR #174 — caminata por el techo en PUZ-07-B y pulso F3) | GDD §6 N7 y SPEC 08 §6.6 describen la inversión real; el fallback quedó como switch de config |
| G-05 / G-06 / G-13 / G-17 / G-18 | #114, #115, #116, #117, #118 (cerradas) | Correcciones de código fusionadas | Specs 03/07/01 reflejan el comportamiento corregido |
| G-09 / G-27 | [#125](https://github.com/juliangt/furiapolis/issues/125) (cerrada) | Beats obligatorios de N3–N6 implementados | SPEC 10 §3 marcado hecho; GDD sin cambios |
| G-10 | [#126](https://github.com/juliangt/furiapolis/issues/126) (cerrada) | Los 43 placeholders reemplazados | SPEC 10 nota de textos definitivos |
| G-11 | [#133](https://github.com/juliangt/furiapolis/issues/133) (**ABIERTA**) | **Aplazado (`future`)** — sin decisión aún | GDD §5.3 y RF-030 marcan las sombras alargadas como aplazadas, pendientes de #133 |
| G-12 | [#124](https://github.com/juliangt/furiapolis/issues/124) (cerrada) | Toggles por capa + reducir parpadeo implementados | SPEC 04 §4 y RF-022 en `hecho` |
| G-14 | [#134](https://github.com/juliangt/furiapolis/issues/134) (cerrada) | Opción A: **reloj diegético construido** (PR #156 — `clockHour` por nivel + `ClockSign`) | GDD §1/§6 se mantienen; SPEC 09 §0 lo documenta |
| G-15 | [#135](https://github.com/juliangt/furiapolis/issues/135) (cerrada) | Opción A: **segundo Sabueso montado** (PR #155) | SPEC 07 §2/§5 y SPEC 09 §N3 dicen ×2 |
| G-16 | [#136](https://github.com/juliangt/furiapolis/issues/136) (cerrada) | Exención de idioma para docs de diseño | AGENTS.md regla 4 + SPEC 02 §6 actualizados |
| G-19 / G-20 / G-22 / G-23 / G-24 / G-25 | #120, #121, #122, #123, #128, #127 (cerradas) | Features implementadas | Specs 07/03/04/09 actualizadas |
| G-21 | [#119](https://github.com/juliangt/furiapolis/issues/119) (cerrada) | **Corregido en código** (PR #143): controles de debug DEV-only y marco del HUD retirado | SPEC 11 §0/§2 ajustado a la realidad (no deuda aceptada) |
| G-26 | [#137](https://github.com/juliangt/furiapolis/issues/137) (cerrada) | Opción B: **reiluminar N7/N8** con la paleta del GDD (PR #154) | GDD §2 se mantiene; SPEC 09 §N7/§N8 citan la decisión |
| G-28 | [#138](https://github.com/juliangt/furiapolis/issues/138) (cerrada) | Opción B: **puente levadizo PUZ-01-E construido** (PR #153) | RF-055 en `hecho`; SPEC 09 §N1 y SPEC 13 lo documentan |
| G-30 | [#139](https://github.com/juliangt/furiapolis/issues/139) (cerrada, wontfix) | SPEC 10 §4 conserva 60–90 s **como aspiración documentada**; las escenas de 32–34 s quedan anotadas | SPEC 10 §4 actualizado con ambas cifras |
| G-31 | — | Convención/validador ya descritos | SPEC 09 §12 y SPEC 13 §12 |
| G-32 | [#141](https://github.com/juliangt/furiapolis/issues/141) (cerrada) | Comentarios de código refrescados (PR #157) | — |
| G-33 | [#140](https://github.com/juliangt/furiapolis/issues/140) (cerrada, wontfix) | AGENTS.md regla 5 queda como **guía de revisión** (sin thresholds configurados), con nota | AGENTS.md regla 5 |

Regla aplicada en los docs: lo que describe comportamiento cambiado por un issue **abierto**
(solo #133) se mantiene como estaba; todo lo demás describe `main`.
