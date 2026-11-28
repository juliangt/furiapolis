# ETAPA 08 — Nivel 1 art pass + Balanza v1

**Estado:** ✅ cerrada — [#9](https://github.com/juliangt/furiapolis/issues/9) resuelta por el [PR #50](https://github.com/juliangt/furiapolis/pull/50) (estado verificado en el issue #145) · **Issue:** [#9](https://github.com/juliangt/furiapolis/issues/9) · **Tamaño:** M · **Depende de:** E07b, E07c, E07d, E07e · **Hito:** cierra **M1 (slice jugable)** · **Spec:** [05 §4](../spec/05-estabilidad-progreso.md), [09 §N1](../spec/09-niveles.md), [11 §3](../spec/11-ui-hud.md), [12 §3](../spec/12-audio-procedural.md)
**Bugs que cierra esta etapa:** [#35](https://github.com/juliangt/furiapolis/issues/35).

## Objetivo

Convertir el N1 graybox en la pieza de vitrina del proyecto y cerrar el bucle de campaña con la primera decisión de La Balanza. Al terminar: **Hito M1 (slice jugable)**.

## Alcance

**Incluye:** art pass de N1 (props de N1, piezas de juego, iluminación por estrato, decoración instanciada, niebla Abisal), Válvula de Distribución con pantalla de Balanza, aplicación real de la matriz de efectos, HUD de ranuras v1 y marcador de Balanza, pase de rendimiento, playtest externo de aceptación.
**No incluye:** prompts de narrativa final (los beats de N1 llegan con E09b), assets fuera de N1.

## Tareas (una por parte, en orden)

- [x] **Assets de N1.** Props `prop.n1.wagon`, `prop.n1.locomotive`, `prop.n1.substation`, `prop.n1.funicular` y `prop.n1.turntable` (prompts PROP-N1-01…05). Insertar cada uno en su posición de puzle con anclajes de nodo con nombre, sin tocar la lógica. Decidir si la vía giratoria viste las plataformas del foso o sale del alcance. *(E08 part 1 — done, see notes below.)*
- [x] **Piezas de juego.** `game.calibration-station` (GAME-01), `game.node-turbine` y `game.node-coil` (GAME-03/04: carcasa de emisores y receptores, en sustitución de los discos provisionales) y `game.floodgate` (GAME-05, para las compuertas de N1). *(E08 part 3 — see notes.)*
- [x] **Iluminación por estrato.** La luz clave, el contraluz y el relleno pasan al manifiesto del nivel (`levels.config.ts`), en lugar de la iluminación global del scaffold. Niebla Abisal definitiva. *(E08 part 2 — see notes.)*
- [x] **Decoración instanciada y post-proceso.** Remaches, vigas y farolas con `InstancedMesh`: menos de 50 draw calls de decoración (RF-123). Preferir emisivos y niebla a luces con sombra: como máximo una luz dinámica con sombra por vista. *(E08 part 2 — 5 draw calls de decoración.)*
- [x] **El Pulso disipa la niebla (RF-024).** Niebla con hueco local durante 8 s tras `pulse:released`; en Visión Esquemática, la niebla se dibuja como trama. *(E08 part 2 — ver nota de verificación.)*
- [x] **Válvula y pantalla de Balanza.** Entidad `BalanceValve` (`game.balance-valve`) al final del funicular, pantalla diegética en dos pasos (RF-104) y marcador en HUD (RF-042). El panel provisional de fin de nivel se sustituye por este flujo. El checkpoint posterior a la decisión debe apuntar a la entrada del nivel siguiente. *(E08 part 4 — see notes below.)*
- [x] **Matriz de efectos aplicable.** Los parámetros base del nivel (conteos, velocidad de plataformas, ventanas de tiempo) salen de los datos y reciben los multiplicadores de `balanceStore`; demostración antes/después en la sala de pruebas o en N1. *(E08 part 5 — see notes below.)*
- [ ] **Sombras expresionistas (opcional).** Las sombras se alargan con la Estabilidad (RF-030) si el presupuesto de render lo permite.
- [ ] **Pase de rendimiento.** N1 completo dentro de 16.6 ms a 1080p; medir en hardware real el coste de la Visión (deuda de E04) y anotar los números. *(Código hecho en E08 part 6 — #46 cerrado, ver notas; la confirmación a 16.6 ms y la medición de la Visión en hardware real quedan para el playtest, y el batching global de kit es #47, antes de E20.)*
- [ ] **Playtest externo de aceptación (M1).** 1–2 personas ajenas al proyecto juegan N1 de principio a fin sin ayuda, en un build de producción; después explican qué hace el Diapasón. Es también el playtest que E07 dejó pendiente.

## Entregables

- N1 pulido, con Juan animado y la primera decisión de campaña funcionando de punta a punta.

## DoD

1. Un jugador externo termina N1 sin ayuda y explica qué hace el Diapasón (**criterio del hito M1**).
2. La decisión de Balanza muestra consecuencias medibles en el nivel o sala de prueba. *(E08 part 5: demo room `?scene=balance&decision=cristal|hierro`.)*
3. 60 FPS a 1080p en GPU media con el art pass completo.
4. `npm run typecheck && npm run lint && npm run test && npm run build` y `npm run assets:verify` en verde; documentación actualizada.

## Riesgos

- **El art pass puede encarecer la iluminación:** preferir emisivos y niebla antes que muchas luces con sombra.
- **Assets que llegan tarde:** si algún prop de N1 no está, la etapa avanza con su placeholder y lo anota; no se bloquea el hito por una pieza.

## Notas de producción

### E08 part 1 — Assets de N1 (issue #9)

Produced via headless Blender scripts following the E06/E07 route
(`scripts/blender/prop01_wagon.py` … `prop05_turntable.py` → Draco level 7
.glb → registry). All five pass `assets:verify` with big margins:

| Prop | Tris | .glb |
| --- | --- | --- |
| `prop.n1.wagon` | 1.5 k | ~2 KB |
| `prop.n1.locomotive` | 1.9 k | ~1.6 KB |
| `prop.n1.substation` | 1.9 k | ~2.2 KB |
| `prop.n1.funicular` | 1.7 k | ~2.1 KB |
| `prop.n1.turntable` | 2.1 k | ~1.7 KB |

Placement / anchor decisions (puzzle logic untouched — visuals only):

- **Wagon (PUZ-01-A)** — mesh swapped inside `WagonPuzzle`'s existing
  RigidBody; the explicit `CuboidCollider` (from `LEVEL_01_WAGON.size`) stays
  the only collision (`colliders={false}` always — this also removes the
  accidental auto-colliders the previous `colliders={undefined}` generated
  from the graybox meshes). Registry preset `none`.
- **Funicular (PUZ-01-D)** — graybox shell replaced by the .glb inside the
  `KinematicCarrier`; deck + interior wall colliders stay in the carrier. The
  west door is the model's named `DoorSlide` node anchored via `useNamedNode`
  and driven by the same slide logic the graybox panel used.
- **Substation (PUZ-01-C)** — receiver housing mounted through `LEVEL_01_KIT`
  (rotation π/2 behind the receiver row at x 52), solid proxy in the registry.
  Receivers, gauge column and gate logic untouched.
- **Turntable (PUZ-01-B)** — DECISION: it dresses the PIT FLOOR, not the
  carriers: the disc (Ø6.8, top protruding 0.1 above the pit floor) sits at
  the bottom of the foso as the mechanism bed, visible through the pit
  opening. The two kinematic platforms keep their `PlatformDressing` (they
  are carriers, not turntables). No proxy (inside `kv.n1.foso`); added to the
  validator's no-proxy allowlist with justification.
- **Locomotive** — decorative parked machine on the andén siding via
  `LEVEL_01_KIT`, solid proxy, clear of the wagon track strip.
- **Preloading** — `levelAssetIds` gained a mechanism-asset parameter so the
  wagon + funicular (mounted by puzzle components, not kit data) join the
  per-level preload set.

Prompt deviations (documented per script docstrings too):

- Wagon prompt (8 m) scaled to the PUZ-01-A gate envelope (body 2.6 × 3.2 ×
  1.6 m, origin at body center) so the mesh matches the existing collider;
  all named nodes kept (DoorSlide, RoofAnchor, bogies, couplers, hatches).
- Funicular prompt (4 × 3.5 m) fitted to the carrier envelope (3.4 × 2.4 m
  deck, origin at deck-slab center); roof shed covers only the east bay so
  the sliding door panel never pokes through geometry (guide posts accept it
  over the open west bay).
- Turntable prompt Ø12 m built at Ø6.8 m to fit the 7 m pit.

Verification: full gate green (`typecheck` / `lint` / `test` (573) /
`build` / `assets:verify`); level-data validator passes with the new kit
placements. Browser (`localhost:5173`, campaign boot): the wagon prop renders
sealing the Túnel 1 arch with its media accent strip, and the funicular car
renders docked — console clean. NOTE: the aim-based end-to-end injection
(hold RMB on a receiver) could not be completed headlessly in this session
(IAB rAF throttling starved the game loop mid-run, and lock-loss pause churn
made synthetic aiming unstable); the solve paths are code-identical to E07
(only mesh swaps inside the same groups/colliders) and remain covered by the
validator + unit suite. Human sanity pass of the four puzzles recommended in
the part-9 playtest.

### E08 part 2 — Iluminación, niebla, decoración instanciada y post-proceso (issue #9)

**Iluminación por estrato (manifiesto).** `LevelAmbience` gained an optional
`lighting` block in the manifest (`levels.config.ts` → `StratumLighting`):
ambient + hemisphere + key (the ONLY dynamic-shadow light, `castShadow` follows
the quality preset) + rim + fill + shadow-free spotlights (`SpotLightFromData`
aims via an `<object3D>` target — cheap volumetric pools read through the fog).
When the block is present the level OWNS lighting: `Experience` skips the
global scaffold `EnvironmentRig` for campaign scenes (both rigs would stack).
N1 Abisal values: warm sodium key (#ffcf9a), cold steel rim, orange ambient;
spot pools over the pit, Túnel 2 and the substation. Rule honored: max 1
shadowed light per view; everything else is emissives + fog.

**Decoración instanciada (RF-123).** New core config `decoration.config.ts`
(presets: rivet / beam / lamp-post / lamp-head / light-shaft) + pure expansion
`scene/levels/decorationInstances.ts` (deterministic trig jitter, tested in
`decorationInstances.test.ts`) + `LevelDecoration` in `levelFramework.tsx`:
ONE `InstancedMesh` per preset written once on mount, zero per-frame work.
`LEVEL_01_DECORATION` in `level-01.data.ts` places rivet rows on every wall
run, ceiling stringers, 12 sodium lamp posts with EMISSIVE heads (no real
lights) and 5 additive light shafts (the fake volumetric, vision-excluded).
Result: **5 decoration draw calls** (DebugPanel "Deco draws (RF-123)" row,
budget < 50) with ~470 rivet instances.

**PostFX preset Abisal.** New `postfx.config.ts` table (`neutral` / `abisal`)
referenced by the manifest (`ambience.postPreset`, present since the manifest
existed). `PostFX` now resolves the stratum preset: Abisal raises bloom
intensity ×1.35 (threshold 0.55, smoothing 0.28 — golden emissives bleed) and
deepens the base vignette (0.30/0.95); the harmony driver animates from that
base. Quality presets still decide IF the pipeline runs and its cost.

**Pulso disipa la niebla (RF-024).** `scene/FogDissipator.tsx` (mounted by
`LevelAmbience`): on `pulse:released` the manifest FogExp2 density ramps to
15 % over 0.35 s, holds 8 s, rolls back over 1.5 s; a dissolving BackSide fog
shell at the pulse origin sells the local hole (1 draw call). In schematic
vision the fog is drawn as TRAMA: real density attenuated to 25 % + a
camera-facing diagonal hatch overlay whose opacity scales with the manifest
density (fog color). All frame work mutates engine objects (refs/uniforms) —
no React state; tuning in `fog.config.ts`.

**Verification.** Gate green: typecheck / lint / test (578) / build /
assets:verify. Browser at 1080p (campaign boot, quality Alta): orange dense
fog, chiaroscuro key + vignette, lamp heads blooming — reads Art Déco
industrial; deco counter 5; console clean (no vite overlay); steady-state fog
density = manifest 0.055. NOTE: synthetic keyboard injection (pulse/vision
toggle) is again not possible headlessly (IAB rAF throttling starves the game
loop — same limitation documented in part 1), so the RF-024 8 s window was
verified at code level (event path shared with the tested pulse consumers) and
the steady-state behavior visually; human sanity pass of pulse + vision trama
recommended for the part-9 playtest. Total scene draw calls ~11.5 k come from
the ~130 multi-node kit .glb instances (plus the shadow pass) — pre-existing;
the RF-123 decoration budget is met with wide margin, and the global draw-call
reduction belongs to the later perf-pass task.

### E08 part 3 — Piezas de juego: GAME-01/03/04/05 (issue #9)

Produced via the same headless Blender route (`scripts/blender/game01_calibration_station.py`,
`game03_node_turbine.py`, `game04_node_coil.py`, `game05_floodgate.py` → Draco level 7 .glb →
registry). All four pass `assets:verify` with wide margins (prompt budgets added to the
verify script's `ASSET_OVERRIDES`):

| Asset | Tris | .glb | Prompt budget |
| --- | --- | --- | --- |
| `game.calibration-station` | 2.7 k | ~100 KB | ≤ 7 k |
| `game.node-turbine` | 0.9 k | ~47 KB | ≤ 5 k |
| `game.node-coil` | 4.4 k | ~77 KB | ≤ 4.5 k |
| `game.floodgate` | 1.3 k | ~61 KB | ≤ 7 k |

Mount points (puzzle logic untouched — visual/collider-registry level only):

- **CalibrationStation** — altar mesh replaces the placeholder primitives inside the same
  entity group; the fixed cylinder proxy stays the only body. Feedback driven through named
  nodes: `GlowNode` (per-instance CLONED emissive material — channel progress + completion
  pulse; the two N1 stations glow independently), `DialNeedle` (spins while channeling),
  `Chimes` (ambient sway). The interaction/checkpoint code path is byte-identical.
- **FrequencyNode housings** — new optional `housing` (`'turbine' | 'coil'`) +
  `housingRotationY` props. Housings stand on the FLOOR under the floating node (child
  offset `-position[1]`; the anchor group already carries the node position) and are
  walk-through (registry `none`), so every puzzle path is identical. The camera-facing disc
  + ring STAY as the band indicator (band color, colorblind pattern, receiver pulse latch,
  interaction target) — they are gameplay UI, not placeholder graybox; the housing replaces
  the "floating nothing" reading. Turbine `WheelSpin` spins on the GAME delta (fast while
  the emitter is active). LEVEL_01_NODES annotates all 6 emitters (turbine) and 7 receivers
  (coil, fronts facing the approaches).
- **Floodgate (PUZ-01-C)** — the exit-arch graybox panel is now `game.floodgate` scaled
  non-uniformly to the arch envelope (model 6×3×0.6 → 4 wide × 3.6 high × 0.7 thick;
  rotation π/2 so model X spans the arch z) inside the same sliding group. The RigidBody now
  uses `colliders={false}` ALWAYS + the explicit CuboidCollider (the old
  `colliders={undefined}` auto-generated a duplicate collider from the graybox mesh — same
  fix as the E08-part-1 wagon). Raycast probe: `__ray(58.5,1.5,0,1,0,0)` hits the gate face
  at x 59.9 as before. `__substation()` latch/solve bridge unchanged.

Prompt deviations (also in the script docstrings): the node-coil wall-mount plate gained
slim standoff feet so N1's free-standing receivers can host it on the floor slabs (still
reads wall-mountable); the floodgate is consumed at the PUZ-01-C arch via per-mount scale.

Preloading: the four ids joined `LEVEL_01_MECHANISM_ASSETS` (scene/levels/index.ts).

Verification: full gate green (typecheck / lint / test (578) / build / assets:verify).
Browser (`localhost:5173`, campaign boot): console clean, no vite overlay; turbine + coil
housings render at the node spots (brass/copper visible under the band discs), calibration
altar renders, gate collider verified by raycast; `__substation()` reports the intact latch
state. NOTE: end-to-end injection could not be re-run headlessly (same IAB rAF-throttling
limitation documented in parts 1–2); the solve paths are code-identical (mesh swap inside
the same groups/colliders) and remain covered by the validator + unit suite. Human sanity
pass in the part-9 playtest.

### E08 part 4 — Válvula de Distribución + pantalla de Balanza v1 (issue #9)

**Asset.** `game.balance-valve` produced via the headless Blender route
(`scripts/blender/game02_balance_valve.py` → Draco level 7 .glb): console
3.0 × 2.2 × 1.0 m at the base-center origin, prompt-faithful named nodes
(`WheelCrystal`/`WheelIron` pivoted on-axis, `BalanceNeedle` pivot, hinged
`GateCrystal`/`GateIron` flags, `InstructionPlate`, `InteractNode_*`
empties). 1.3 k tris (budget 8 k); `assets:verify` green with the prompt
budget added to `ASSET_OVERRIDES`. Deviation: the outlet gates sit on the
console FRONT (top-left "torres" / bottom-right "subsuelo" plates with
hinged indicator flags) instead of literal up/down offsets so both stay at
eye height. Registry preset `none` + fixed box proxy mounted by the entity
(same route as GAME-01). Joins `LEVEL_01_MECHANISM_ASSETS` (preload).

**Entity.** `src/entities/BalanceValve.tsx` — extends `InteractiveNode`
(entity registration, `interactive` kind) and follows the CalibrationStation
interaction conventions (central `registerInteractable` + the single E edge
via `interaction:activated`). ARMING: this session's `level:completed` for
its level, OR the restored exit latch (`armOnPuzzle: 'PUZ-01-D'`) so a save
restored past the exit still offers the pending decision. `disabled` once
its decision slot is filled (RF-044: final for the run — a decided valve
never reopens the flow, verified after reload). While the overlay is open
the player controller pins to `interacting`; the pin releases when the
overlay closes (confirm or cancel) and on unmount. Frame work mutates only
named-node transforms (needle settles to the chosen side ±30°, chosen wheel
spins open, chosen gate flag raises — GAME delta, RF-137).

**Placement.** New "Balanza vestibule" floor slab (x 76..94, z ±5, top y
0.1) past the exit arch, so the parked car (center x 86) and the console
(x 90, front facing west/−X) stand on solid ground; `balanza` dev landmark
added (`__tpLandmark('balanza')`).

**Overlay (RF-104, SPEC 11 §3).** `src/ui/BalanceOverlay.tsx` + new
`core/store/balanceUiStore.ts` (UI step machine: choose → confirm → closed;
`open` refuses decided slots; `back` undoes only the step). Step 1: two
lever plates (cristal/hierro) with diegetic one-liners + current tally
"X Cristal · Y Hierro (n/8)". Step 2: consequence preview — one diegetic
sentence per E05 effect-matrix parameter (`balance.consequence.*` catalog
keys, SPEC 05 §5 no-jargon rule) + confirm. v1 is keyboard-driven while the
pointer stays LOCKED (← → / 1 2 choose, E/Enter confirm, Esc back/close;
buttons kept as mouse fallback) — the pointer-lock↔pause churn makes an
unlocking HTML overlay unusable mid-play; the definitive diegetic camera
composition is E19. All strings in the i18n catalog (`balance.*`, es-AR).

**Campaign flow.** `level:completed` semantics UNCHANGED (funicular arrival
still emits it; `CampaignScene` still advances on non-null next). What
changed: the end-of-demo panel (`LevelCompletedOverlay`) no longer fires
directly on the event for the LAST level — it now waits until the valve
decision for that level exists in `balanceStore` (the demo ends on the
confirmed balance, not on the ride). Confirm path untouched:
`balanceStore.confirmDecision` emits `balance:decision-confirmed` +
`balance:effects-applied` + `checkpoint:requested` (falls back to the
current level's entry station while only N1 exists — SPEC 05 §4.1 rule),
and `saveStore` persists it. NO save-schema change: `balance` was in v1
from the start.

**HUD (RF-042).** `BalanceMarker` in the HUD (playing only): running tally,
store-subscription only (array-ref selector — a fresh-object selector
`selectBalanceTally` in a component loops `useSyncExternalStore`; the
initial build had exactly that bug and was caught by the browser boot).

**Verification.** Gate green: typecheck / lint / test (588) / build /
assets:verify. Browser (localhost:5173, campaign boot): app boots clean
(no vite overlay, 10 s error-capture empty), console renders at the
vestibule with its twin wheels, HUD marker reads the tally. End-to-end
valve flow verified in-browser: bus-level `interaction:activated` opens the
overlay (armed via the planted PUZ-01-D save), ← →/Enter flow records
"hierro", save written with `balance: ["hierro"]` + checkpoint, panel
"Reparto registrado" shows after `level:completed`, RELOAD restores the
decision (marker "0 Cristal · 1 Hierro", store `["hierro"]`) and the valve
stays disabled. PUZ paths unaffected (`__substation()` latch intact,
funicular restores `arrived`). NOTE: the aimed camera cone (RF-007, 45°)
could not be driven headlessly — same IAB limitation documented in parts
1–3 (no pointer-lock orbit injection), so the prompt selection itself
(shared, tested code path with CalibrationStation) needs the part-9 human
playtest; the entity activation path was exercised through the same bus
event the E edge emits.

### E08 part 5 — Matriz de efectos aplicable + sala demo A/B (issue #9)

**Application path (core owns the rules).** `core/systems/balance.ts` gained
`balanceConsumerScales(effects)` — the SINGLE mapping from the §4.2 matrix
parameters to the consumers that exist today:

- `platform-cycle` → carrier cruise AND orbit speeds (`carrierSpeed`).
- `timer-window` → every timed window (today: carrier dwell, `timedWindow`).
- `steam-leaks` → steam presence proxies until level data defines actual
  leak counts: FogExp2 density + steam-jet ON window (`steamWindow`) + lamp
  emissive (`lampEmissive`). `watcher-patrols` / `turrets` stay out (their
  consumers are spawn lists, E09/E13). Unit-tested (neutral = identity).

**Wiring (dependency invariant respected).** New scene-side hook
`scene/levels/balanceParams.ts` (`useBalanceScaledParams(levelIndex)`) —
subscribes to `balanceStore.decisions` (array-ref selector, the E08-part-4
lesson) and resolves scales via the pure system; `core/config` stays leaf.
Consumers now read SCALED values: `RotatingPitPlatforms` (speed ×
carrierSpeed, dwell × timedWindow), `FunicularPuzzle` (cruise ×
carrierSpeed), `Level01` (manifest fog density × steamDensity,
`LevelDecoration` gained `emissiveIntensityScale` × lampEmissive). Level 1
is always neutral (decision n shapes n+1), so campaign N1 renders
byte-identical — but the consumers run the real application path.

**A/B demo room (dev-only).** `scene/sandbox/BalanceDemoScene.tsx`, gated
`?scene=balance` in `Experience.tsx` (static `import.meta.env.DEV` gate,
stripped from prod dist — verified by grep). Seeded with
`?decision=cristal|hierro` (store `restore` on mount; also dev-gated). Same
room content under both decisions: shuttle + orbit disc (speed), steam jet
DamageVolume with RF-133 cycle (ON window), Abisal FogExp2 (density),
emissive lamp posts, decision plate (catalog keys `balance.demo.*`).
`__balanceDemo()` dev bridge reports decision/effect set/scales/carrier
telemetry for headless verification.

**Verification.** Gate green (typecheck / lint / test (590) / build). Prod
dist grep: zero `balance-demo` / `BalanceDemo` markers (only the i18n
catalog strings ship, like every other `balance.*` key — the dictionary is
bundled by design). Headless capture (chrome-headless-shell + CDP via node
WebSocket, SwiftShader):
`docs/plan/media/e08-balance-demo/{cristal,hierro}.png` + comment on
issue #9. Bridge readback proves the matrix live: cristal
`{steamDensity:1.25, carrierSpeed:1.15, timedWindow:0.9, steamWindow:1.25,
lampEmissive:1.25}` (disc omega 0.805 rad/s), hierro `{0.75, 0.85, 1.1,
0.75, 0.75}` (omega 0.595 rad/s). Console clean in both runs.

### E08 part 6 — HUD de ranuras v1 + pase de rendimiento N1 (issue #9)

**HUD de ranuras v1 (SPEC 11 §2/§3).** `SlotHUD` gets its first art pass
(definitive art stays E19): the bottom-center strip becomes THREE ART DÉCO
MEDALLIONS, top right per the SPEC 11 §2 permanent-HUD table — ink disc in a
stepped brass ring, active slot wears the brass frame (double gold ring +
glow + lift), empty/locked rings dashed, locked keeps its reason caption
(catalog, no new hardcoded strings). Filled slots show the band-colored disc
plus a caption line (exact Hz + phase word); the phase gets DUAL CHANNEL
(SPEC 11 §4): a triangle glyph that flips 180° when inverted ("icono girado")
next to the word. Colorblind mode now applies the band's distinguishing
pattern (SPEC 04 §6 dashed/dotted/double) as the disc outline, subscribed
atomically from `settingsStore`. Subscription discipline unchanged (atomic
selectors; channel progress still written straight to the DOM at ~10 Hz).

**Perf pass (#46, player subtree).** `scripts/blender/chr02_diapason.py`
gained a merge-by-material pass before export: only the animated subtrees
stay separate (3 `IndicatorSlot` pivots' frame+crystal, `ActiveSlotFlag`);
all static rigid meshes (coil turns, rivets, straps, diaphragm holes...) are
joined into ONE mesh per material, transforms baked, parented to the root.
Result: the .glb goes from 40 meshes/40 primitives to 8 meshes/11
primitives (27.6 KB, was 60.7 KB); named nodes intact (mount check +
`assets:verify` green). `DiapasonTool` additionally sets
`castShadow={false}` (wrist tool shadow = invisible noise) so the merged
meshes also leave the key light's shadow pass.

**Perf measurements (headless, DEV build, chrome-headless-shell +
SwiftShader @1280×720; ABSOLUTE FPS NOT MEANINGFUL — throttled GL; only
relative counts are exact, from `window.__renderInfo` + scene traversal,
same landmark, stashed/unstashed tree):**

| View | Metric | Before | After | Δ |
| --- | --- | --- | --- | --- |
| tracks-room-west | total draw calls (main+shadow) | 12,963 | 12,894 | **−69** |
| tracks-room-west | visible scene meshes | 12,527 | 12,498 | −29 |
| tracks-room-west | rendered triangles | 473,799 | 470,511 | −3,288 (shadow pass no longer renders the tool) |
| tracks-room-west | player subtree meshes | 41 | 12 | **−29** |
| balanza | total draw calls | 11,737 | 11,720 | −17 (player mostly out of frame) |

Player subtree = 12 meshes (1 skinned `JuanMesh` + 11 Diapasón primitives),
tris unchanged (4,380 — pure draw-call merge, zero visual loss).

**Scope notes.** Light budget re-audited: N1 manifest has exactly ONE
dynamic-shadow light (the key; `castShadow` follows the quality preset),
3 shadow-free spot pools, 3 point accents, emissive decoration — rule
honored; no cheap win there. Texture sizes fine (assets are tiny Draco
.glbs; HUD/world band textures are procedural). Quality presets already
disable the shadow pass entirely on Baja and the postfx pipeline by preset.
The ~11–13 k global draw calls are the ~130 un-batched kit .glb instances —
that is **issue #47 (kit batching), explicitly out of scope here, before
E20**; it remains the dominant cost.

**Verification.** Gate green: typecheck / lint / test (590) / build /
`assets:verify` (34 assets, 0 errors). Browser (localhost:5173, campaign
boot): HUD medallions render top right — active slot 1 with brass ring,
slots 2/3 dashed with "BLOQUEADA · REQUIERE N2/N5" captions, VACÍA status,
mode strip below; Juan + Diapasón render unchanged in-scene (merged mesh);
console clean. Absolute 60 FPS @1080p confirmation (DoD 3) and the real-
hardware Visión cost measurement (E04 debt) need the human playtest —
DoD items 1 and 3 stay open for that reason.
