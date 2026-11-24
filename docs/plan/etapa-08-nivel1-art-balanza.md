# ETAPA 08 — Nivel 1 art pass + Balanza v1

**Estado:** en curso (partes 1–2 hechas) · **Issue:** [#9](https://github.com/juliangt/furiapolis/issues/9) · **Tamaño:** M · **Depende de:** E07b, E07c, E07d, E07e · **Hito:** cierra **M1 (slice jugable)** · **Spec:** [05 §4](../spec/05-estabilidad-progreso.md), [09 §N1](../spec/09-niveles.md), [11 §3](../spec/11-ui-hud.md), [12 §3](../spec/12-audio-procedural.md)
**Bugs que cierra esta etapa:** [#35](https://github.com/juliangt/furiapolis/issues/35).

## Objetivo

Convertir el N1 graybox en la pieza de vitrina del proyecto y cerrar el bucle de campaña con la primera decisión de La Balanza. Al terminar: **Hito M1 (slice jugable)**.

## Alcance

**Incluye:** art pass de N1 (props de N1, piezas de juego, iluminación por estrato, decoración instanciada, niebla Abisal), Válvula de Distribución con pantalla de Balanza, aplicación real de la matriz de efectos, HUD de ranuras v1 y marcador de Balanza, pase de rendimiento, playtest externo de aceptación.
**No incluye:** prompts de narrativa final (los beats de N1 llegan con E09b), assets fuera de N1.

## Tareas (una por parte, en orden)

- [x] **Assets de N1.** Props `prop.n1.wagon`, `prop.n1.locomotive`, `prop.n1.substation`, `prop.n1.funicular` y `prop.n1.turntable` (prompts PROP-N1-01…05). Insertar cada uno en su posición de puzle con anclajes de nodo con nombre, sin tocar la lógica. Decidir si la vía giratoria viste las plataformas del foso o sale del alcance. *(E08 part 1 — done, see notes below.)*
- [ ] **Piezas de juego.** `game.calibration-station` (GAME-01), `game.node-turbine` y `game.node-coil` (GAME-03/04: carcasa de emisores y receptores, en sustitución de los discos provisionales) y `game.floodgate` (GAME-05, para las compuertas de N1).
- [x] **Iluminación por estrato.** La luz clave, el contraluz y el relleno pasan al manifiesto del nivel (`levels.config.ts`), en lugar de la iluminación global del scaffold. Niebla Abisal definitiva. *(E08 part 2 — see notes.)*
- [x] **Decoración instanciada y post-proceso.** Remaches, vigas y farolas con `InstancedMesh`: menos de 50 draw calls de decoración (RF-123). Preferir emisivos y niebla a luces con sombra: como máximo una luz dinámica con sombra por vista. *(E08 part 2 — 5 draw calls de decoración.)*
- [x] **El Pulso disipa la niebla (RF-024).** Niebla con hueco local durante 8 s tras `pulse:released`; en Visión Esquemática, la niebla se dibuja como trama. *(E08 part 2 — ver nota de verificación.)*
- [ ] **Válvula y pantalla de Balanza.** Entidad `BalanceValve` (`game.balance-valve`) al final del funicular, pantalla diegética en dos pasos (RF-104) y marcador en HUD (RF-042). El panel provisional de fin de nivel se sustituye por este flujo. El checkpoint posterior a la decisión debe apuntar a la entrada del nivel siguiente.
- [ ] **Matriz de efectos aplicable.** Los parámetros base del nivel (conteos, velocidad de plataformas, ventanas de tiempo) salen de los datos y reciben los multiplicadores de `balanceStore`; demostración antes/después en la sala de pruebas o en N1.
- [ ] **Sombras expresionistas (opcional).** Las sombras se alargan con la Estabilidad (RF-030) si el presupuesto de render lo permite.
- [ ] **Pase de rendimiento.** N1 completo dentro de 16.6 ms a 1080p; medir en hardware real el coste de la Visión (deuda de E04) y anotar los números.
- [ ] **Playtest externo de aceptación (M1).** 1–2 personas ajenas al proyecto juegan N1 de principio a fin sin ayuda, en un build de producción; después explican qué hace el Diapasón. Es también el playtest que E07 dejó pendiente.

## Entregables

- N1 pulido, con Kael animado y la primera decisión de campaña funcionando de punta a punta.

## DoD

1. Un jugador externo termina N1 sin ayuda y explica qué hace el Diapasón (**criterio del hito M1**).
2. La decisión de Balanza muestra consecuencias medibles en el nivel o sala de prueba.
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
