/**
 * Manifiesto centralizado de assets.
 *
 * Todos los .glb exportados desde Blender y texturas se declaran AQUÍ.
 * El resto del código referencia assets por id (nunca por ruta suelta),
 * lo que permite mover/re-nombrar/comprimir archivos en un solo sitio.
 */

/**
 * Collision (RF-131, SPEC 13 §2.1): .glb files contribute NO collision.
 * Every solid kit piece declares its **proxy** here — simple shapes (boxes /
 * cylinder), never the mesh. `LevelKit` mounts one fixed RigidBody with these
 * shapes next to each placement (a placement may override it from the level
 * data), and `assets:verify` checks the preset against the .glb bounding box:
 * - 'contains': the .glb bbox must fit INSIDE the proxy (walls, railings —
 *   the proxy is never smaller than what is visible).
 * - 'fit': the proxy must fit INSIDE the bbox (deliberately conservative or
 *   partial proxies: vault crowns, foundry columns, walkway stairs).
 */
export type ColliderShape =
  | {
      type: 'box';
      /** Box half-extents (m). */
      halfExtents: readonly [number, number, number];
      /** Box center relative to the asset placement origin (m). */
      offset?: readonly [number, number, number];
      /** Y rotation (rad) — used to segment arcs (curved railing). */
      rotY?: number;
    }
  | {
      type: 'cylinder';
      /** Radius (m). */
      radius: number;
      /** Half-height (m). */
      halfHeight: number;
      offset?: readonly [number, number, number];
    };

export type ColliderPreset =
  /** No collision: decorative/background piece, or collision provided elsewhere (slab, mechanism body). */
  | { kind: 'none' }
  /** Solid piece: LevelKit mounts a fixed RigidBody with these shapes. */
  | { kind: 'solid'; shapes: readonly ColliderShape[]; verify: 'contains' | 'fit' };

/** Definición de un modelo exportado desde Blender (.glb). */
export interface ModelAssetDefinition {
  url: string;
  /** true → el archivo fue comprimido con Draco (gltf-pipeline / Blender). */
  draco: boolean;
  /** Procedencia del asset; útil para tooling y debug. */
  source: 'blender-export' | 'generated-fixture';
  /**
   * Collision proxy (SPEC 13 §2.1). Absent = `kind: 'none'`. Normative
   * presets derived from the docs/blender/kit/ prompts, checked against each
   * .glb's real bounding box by scripts/verify-assets.mjs.
   */
  collider?: ColliderPreset;
  /**
   * glTF clip names the Blender prompt/plan fixes for this asset (in-place
   * NLA actions). Documentation contract for consumers (AnimationMixer
   * wiring) — `assets:verify` cross-checks the list against the .glb's
   * actual clips.
   */
  animations?: readonly string[];
}

/** Definición de una textura suelta (no embebida en el .glb). */
export interface TextureAssetDefinition {
  url: string;
  /** 'srgb' para color, 'linear' para datos (normal maps, roughness...). */
  colorSpace?: 'srgb' | 'linear';
}

/**
 * Modelos .glb. Los ids siguen la convención `dominio.nombre`.
 * Los fixtures de prueba se regeneran con `npm run assets`.
 */
export const MODEL_ASSETS = {
  'test.monolith': {
    url: '/models/test/monolith.glb',
    draco: false,
    source: 'generated-fixture',
  },
  'test.crate': {
    url: '/models/test/crate.glb',
    draco: false,
    source: 'generated-fixture',
  },
  // E06 modular kit — Blender exports (Draco level 7), see docs/blender/kit/.
  'kit.wall-brick-straight': {
    url: '/models/kit/wall-brick-straight.glb',
    draco: true,
    source: 'blender-export',
    // KIT-01 (SPEC 13 §2.1): solid box 4 x 4 x 0.5, origin at base center,
    // centered on the wall core (the .glb relief protrudes up to ~0.25 m
    // beyond the core; the proxy stays at the visible face — verify 'fit').
    collider: {
      kind: 'solid',
      verify: 'fit',
      shapes: [{ type: 'box', halfExtents: [2, 2, 0.25], offset: [0, 2, 0.105] }],
    },
  },
  'kit.wall-brick-arch': {
    url: '/models/kit/wall-brick-arch.glb',
    draco: true,
    source: 'blender-export',
    // KIT-02: two side pillars (full height, outside the 1.6 m opening) +
    // shoulder boxes above the semicircle springing + lintel over the crown.
    // Opening (x -0.8..0.8, up to y 3.2) stays passable (>= 1.2 m min width).
    collider: {
      kind: 'solid',
      verify: 'fit',
      shapes: [
        { type: 'box', halfExtents: [0.6, 2, 0.16], offset: [-1.4, 2, 0] },
        { type: 'box', halfExtents: [0.6, 2, 0.16], offset: [1.4, 2, 0] },
        { type: 'box', halfExtents: [0.2, 0.4, 0.16], offset: [-1, 2.8, 0] },
        { type: 'box', halfExtents: [0.2, 0.4, 0.16], offset: [1, 2.8, 0] },
        { type: 'box', halfExtents: [0.8, 0.4, 0.16], offset: [0, 3.6, 0] },
      ],
    },
  },
  'kit.vault-tunnel': {
    url: '/models/kit/vault-tunnel.glb',
    draco: true,
    source: 'blender-export',
    // KIT-03: crown box only — above jump reach; its job is keeping the
    // camera boom arm from poking through the vault (SPEC 13 §2.1 KIT-03).
    collider: {
      kind: 'solid',
      verify: 'fit',
      shapes: [{ type: 'box', halfExtents: [2, 0.25, 1.4], offset: [0, 2.22, 0] }],
    },
  },
  'kit.beam-riveted': {
    url: '/models/kit/beam-riveted.glb',
    draco: true,
    source: 'blender-export',
    // KIT-04: centered box, walkable over when flush with the floor.
    collider: {
      kind: 'solid',
      verify: 'contains',
      shapes: [{ type: 'box', halfExtents: [2, 0.265, 0.24], offset: [0, 0.015, -0.04] }],
    },
  },
  'kit.column-foundry': {
    url: '/models/kit/column-foundry.glb',
    draco: true,
    source: 'blender-export',
    // KIT-06: cylinder around the 0.6 m shaft (fit: the base/capital flare is
    // wider than the normative r 0.3 and stays passable decoration).
    collider: {
      kind: 'solid',
      verify: 'fit',
      shapes: [{ type: 'cylinder', radius: 0.3, halfHeight: 2, offset: [0, 2, 0] }],
    },
  },
  'kit.plate-floor': {
    url: '/models/kit/plate-floor.glb',
    draco: true,
    source: 'blender-export',
    // KIT-17: collision comes from the room slab (LevelFloors), not the plate.
    collider: { kind: 'none' },
  },
  'kit.walkway-stairs': {
    url: '/models/kit/walkway-stairs.glb',
    draco: true,
    source: 'blender-export',
    // KIT-18: six stepped boxes + landing (NEVER a ramp: ~47 deg slope exceeds
    // the 45 deg max; autostep 0.35 m climbs the 0.25 m steps) + two thin
    // railing boxes on the sides.
    collider: {
      kind: 'solid',
      verify: 'fit',
      shapes: [
        ...Array.from({ length: 6 }, (_, i) => ({
          type: 'box' as const,
          halfExtents: [(2 - i * (1 / 3)) / 2, (1.5 - i * 0.25) / 2, 0.7] as const,
          offset: [(2 + i * (1 / 3)) / 2, (1.5 - i * 0.25) / 2, 0] as const,
        })),
        // Railings thickened 0.05 -> 0.1 m (issue #84) — the 0.05 m boxes
        // were tunnelable. The mesh bbox depth is ±0.70, so 0.1 m (hz 0.05)
        // at offset ±0.675 is the largest that stays inside ('fit' gate).
        { type: 'box', halfExtents: [1, 0.525, 0.05], offset: [1, 2.025, -0.675] },
        { type: 'box', halfExtents: [1, 0.525, 0.05], offset: [1, 2.025, 0.675] },
      ],
    },
  },
  'kit.column-artdeco': {
    url: '/models/kit/column-artdeco.glb',
    draco: true,
    source: 'blender-export',
    // KIT-05: box 0.9 x 5.0 x 0.9, origin at base center.
    collider: {
      kind: 'solid',
      verify: 'contains',
      shapes: [{ type: 'box', halfExtents: [0.45, 2.5, 0.45], offset: [0, 2.5, 0] }],
    },
  },
  'kit.dome-copper': {
    url: '/models/kit/dome-copper.glb',
    draco: true,
    source: 'blender-export',
    // KIT-07: background/skyline — no proxy (SPEC 13 §2.1).
    collider: { kind: 'none' },
  },
  'kit.facade-artdeco': {
    url: '/models/kit/facade-artdeco.glb',
    draco: true,
    source: 'blender-export',
    // KIT-19: box 4 x 8 x 0.6 — the windows are NOT openings.
    collider: {
      kind: 'solid',
      verify: 'contains',
      shapes: [{ type: 'box', halfExtents: [2, 4, 0.4], offset: [0, 4, -0.05] }],
    },
  },
  'kit.mansard-roof': {
    url: '/models/kit/mansard-roof.glb',
    draco: true,
    source: 'blender-export',
    // KIT-20: rooftop dressing — no proxy (SPEC 13 §2.1).
    collider: { kind: 'none' },
  },
  // E06 part 4 — mechanisms (KIT-10..14/16), see docs/blender/kit/.
  'kit.gear-small': {
    url: '/models/kit/gear-small.glb',
    draco: true,
    source: 'blender-export',
    // KIT-10..12: no DEFAULT proxy — the gears also play as ANIMATED dressing
    // (ending cutscene rotates them), so a registry preset would freeze a
    // static collider onto a moving visual. Contract: every STATIC placement
    // within player reach (band 0-2.2 m) must override `collider` with a
    // disc cylinder in the level data; `kitColliderCoverage.test.ts` fails
    // any low-mounted placement that does not (issue #84).
    collider: { kind: 'none' },
  },
  'kit.gear-medium': {
    url: '/models/kit/gear-medium.glb',
    draco: true,
    source: 'blender-export',
    // KIT-11: see gear-small.
    collider: { kind: 'none' },
  },
  'kit.gear-large': {
    url: '/models/kit/gear-large.glb',
    draco: true,
    source: 'blender-export',
    // KIT-12: see gear-small.
    collider: { kind: 'none' },
  },
  'kit.pipe-straight': {
    url: '/models/kit/pipe-straight.glb',
    draco: true,
    source: 'blender-export',
    // KIT-13: no DEFAULT proxy when mounted above the 2.2 m player band (N1
    // overhead dressing). A STATIC placement inside the band must override
    // `collider` with a cylinder in the level data — enforced by
    // `kitColliderCoverage.test.ts` (issue #84).
    collider: { kind: 'none' },
  },
  'kit.pipe-elbow': {
    url: '/models/kit/pipe-elbow.glb',
    draco: true,
    source: 'blender-export',
    // KIT-14: see pipe-straight.
    collider: { kind: 'none' },
  },
  'kit.valve-giant': {
    url: '/models/kit/valve-giant.glb',
    draco: true,
    source: 'blender-export',
    // KIT-16: box 1.2 x 1.6 x 1.2 extended to cover the full .glb bbox
    // (body + handwheel reach x -0.5..1.46).
    collider: {
      kind: 'solid',
      verify: 'contains',
      shapes: [{ type: 'box', halfExtents: [0.98, 0.8, 0.57], offset: [0.48, 0.8, 0] }],
    },
  },
  // E06 part 5 — urban (KIT-08/09/15), see docs/blender/kit/.
  'kit.railing-straight': {
    url: '/models/kit/railing-straight.glb',
    draco: true,
    source: 'blender-export',
    // KIT-08: solid box 2 x 1.05 x 0.12 — blocks walking, jumpable (1.2 m).
    // Proxy thickened 0.12 -> 0.2 m (issue #84): the mesh is thinner than the
    // proxy, but the 'contains' gate only requires the proxy to cover the
    // .glb bbox, and a 0.12 m collider was tunnelable before KCC substepping.
    collider: {
      kind: 'solid',
      verify: 'contains',
      shapes: [{ type: 'box', halfExtents: [1.06, 0.53, 0.1], offset: [0, 0.53, 0] }],
    },
  },
  'kit.railing-curve': {
    url: '/models/kit/railing-curve.glb',
    draco: true,
    source: 'blender-export',
    // KIT-09: three tangent boxes segmenting the 90 deg arc (R 1.5, from the
    // +X axis toward -Z), centers at 15/45/75 deg (proxy radius 1.47 and
    // slim half-lengths keep every box corner inside the mesh bbox).
    // Thickness 0.10 -> 0.2 m requested (issue #84), but the mesh bbox is
    // only ±1.55 in the arc plane: hz 0.1 corners stick out ('fit' gate
    // fails). 0.1 m (hz 0.05) is the largest even 0.05-step that stays
    // inside — double the original, and substepping covers the rest.
    collider: {
      kind: 'solid',
      verify: 'fit',
      shapes: [15, 45, 75].map((deg) => {
        const a = (deg * Math.PI) / 180;
        return {
          type: 'box' as const,
          halfExtents: [0.4, 0.53, 0.05] as const,
          offset: [1.47 * Math.cos(a), 0.53, -1.47 * Math.sin(a)] as const,
          rotY: Math.PI / 2 + a,
        };
      }),
    },
  },
  // E07d part 1 — first rigged character (CHR-01), see docs/blender/personajes/.
  'char.juan': {
    url: '/models/chars/juan.glb',
    draco: true,
    source: 'blender-export',
    // No proxy: the playable body is a Rapier kinematic capsule driven by the
    // character controller (SPEC 13 §1); the mesh must never collide.
    collider: { kind: 'none' },
  },
  // E15 part 4 — Dr. Varga NPC (CHR-03), see docs/blender/personajes/.
  'char.varga': {
    url: '/models/chars/varga.glb',
    draco: true,
    source: 'blender-export',
    // No proxy: the NPC is non-combat scenery (SPEC 09 §N7 — present but not
    // fought); the mesh never collides. Clips: idle / talk / gesture_reveal /
    // work / collapse (prompt's 5 minimum), all in place.
    collider: { kind: 'none' },
  },
  // E07d part 2 — Juan's tool (CHR-02), see docs/blender/personajes/.
  'tool.diapason': {
    url: '/models/chars/diapason.glb',
    draco: true,
    source: 'blender-export',
    // No proxy: it mounts on Juan's ForkMount anchor (attached prop); the
    // player capsule already carries the collision.
    collider: { kind: 'none' },
  },
  'kit.lamp-monumental': {
    url: '/models/kit/lamp-monumental.glb',
    draco: true,
    source: 'blender-export',
    // KIT-15 (optional preset, enabled): slender base/fuste box covering the
    // .glb bbox (the mast arm reaches x 0.7).
    collider: {
      kind: 'solid',
      verify: 'contains',
      shapes: [{ type: 'box', halfExtents: [0.5, 2.24, 0.25], offset: [0.22, 2.24, 0] }],
    },
  },
  // E08 part 1 — N1 hero props (PROP-N1-01..05), see docs/blender/props/.
  'prop.n1.wagon': {
    url: '/models/props/n1-wagon.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N1-01: PUZ-01-A gate — WagonPuzzle mounts the mesh INSIDE its own
    // RigidBody (explicit CuboidCollider from LEVEL_01_WAGON.size, dropped on
    // departure); the mesh itself never collides (RF-131).
    collider: { kind: 'none' },
  },
  'prop.n1.locomotive': {
    url: '/models/props/n1-locomotive.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N1-02: decorative parked machine on the andén siding — solid box
    // over the real bbox (bumper chains dip to y -0.06; pantograph shoes top
    // at 3.64; bumper beams reach x 3.22).
    collider: {
      kind: 'solid',
      verify: 'contains',
      shapes: [{ type: 'box', halfExtents: [3.25, 1.88, 1.45], offset: [0, 1.82, 0] }],
    },
  },
  'prop.n1.substation': {
    url: '/models/props/n1-substation.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N1-03: receiver housing panel (6 long x 3.44 tall x 1.22 deep incl.
    // bus bars + ground plate) behind the PUZ-01-C row; injected from the open
    // west side, so the panel itself is the only solid. (E12 props pass: the
    // exported panel is 1.22 deep — the stub-era proxy undersold the depth and
    // surfaced when verify-assets gained norm-based registry lookup.)
    collider: {
      kind: 'solid',
      verify: 'contains',
      shapes: [{ type: 'box', halfExtents: [3.03, 1.72, 0.62], offset: [0, 1.72, -0.14] }],
    },
  },
  'prop.n1.funicular': {
    url: '/models/props/n1-funicular.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N1-04: PUZ-01-D carrier deck — the KinematicCarrier owns the deck
    // + interior wall colliders (FunicularPuzzle); the cage mesh is visual
    // only and must stay walkable-through (RF-131).
    collider: { kind: 'none' },
  },
  'prop.n1.turntable': {
    url: '/models/props/n1-turntable.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N1-05: pit-floor dressing below the kill volume (kv.n1.foso) —
    // unreachable decoration, no proxy (SPEC 13 §2.1).
    collider: { kind: 'none' },
  },
  // E08 part 3 — N1 game-system housings (GAME-01/03/04/05), see
  // docs/blender/sistemas/.
  'game.calibration-station': {
    url: '/models/game/calibration-station.glb',
    draco: true,
    source: 'blender-export',
    // GAME-01: checkpoint altar — the CalibrationStation entity mounts its own
    // fixed cylinder proxy (r 0.75) over the pedestal; the mesh never collides.
    collider: { kind: 'none' },
  },
  'game.node-turbine': {
    url: '/models/game/node-turbine.glb',
    draco: true,
    source: 'blender-export',
    // GAME-03: emitter housing mounted by FrequencyNode at the node spot.
    // The ENTITY mounts a fixed box proxy over the housing body (issue #84:
    // it is a solid-looking machine inside the player band), topped ~0.2 m
    // below the node anchor so targeting LOS never hits its own collider.
    collider: { kind: 'none' },
  },
  'game.node-coil': {
    url: '/models/game/node-coil.glb',
    draco: true,
    source: 'blender-export',
    // GAME-04: receiver housing, same rule as node-turbine (entity proxy).
    collider: { kind: 'none' },
  },
  'game.floodgate': {
    url: '/models/game/floodgate.glb',
    draco: true,
    source: 'blender-export',
    // GAME-05: PUZ-01-C exit-arch gate — SubstationPuzzle owns the explicit
    // CuboidCollider (LEVEL_01_SUBSTATION.gate.size) that drops on solve; the
    // mesh is visual only and mounts scaled to the arch envelope.
    collider: { kind: 'none' },
  },
  'game.balance-valve': {
    url: '/models/game/balance-valve.glb',
    draco: true,
    source: 'blender-export',
    // GAME-02: level-end decision console (La Balanza, SPEC 05 §4.1) — the
    // BalanceValve entity mounts a fixed box proxy over the desk/cabinet so
    // Juan cannot walk through it (RF-131 spirit, same route as GAME-01);
    // the mesh never collides.
    collider: { kind: 'none' },
  },
  // E09b part 1 — narrative diegetic channels (CHR-04/05), see
  // docs/blender/personajes/.
  'prop.voice-tube': {
    url: '/models/props/voice-tube.glb',
    draco: true,
    source: 'blender-export',
    // CHR-04: solid box over the real bbox (horn mouth Ø0.28 -> x ±0.14;
    // lip ring reaches y 0.726; socket rim tops at z 0.945). Origin at the
    // wall-bracket base, facing +Y.
    collider: {
      kind: 'solid',
      verify: 'contains',
      shapes: [{ type: 'box', halfExtents: [0.15, 0.48, 0.37], offset: [0, 0.47, -0.36] }],
    },
  },
  'prop.vance-screen': {
    url: '/models/props/vance-screen.glb',
    draco: true,
    source: 'blender-export',
    // CHR-05: solid box over the real bbox (4 m panel fitting the KIT-19
    // facade module; projector pods hang to z -2.43 and reach y 0.885).
    // Origin at the center of the back face, facing +Y.
    collider: {
      kind: 'solid',
      verify: 'contains',
      shapes: [{ type: 'box', halfExtents: [2.0, 1.97, 0.45], offset: [0, -0.46, -0.44] }],
    },
  },
  // E09 part 1 — first enemy (ENM-01), see docs/blender/enemigos/.
  'enemy.watcher': {
    url: '/models/enemies/watcher.glb',
    draco: true,
    source: 'blender-export',
    // ENM-01 v1 FSM clip set (issue #10 task list — 6 clips; the prompt's
    // `chase`/`search` are deferred to the FSM part). In-place clips: the
    // FSM drives translation. The detection cone projects from the
    // `LampHead` bone node (head center, forward -Y at export).
    animations: ['idle', 'patrol', 'alert', 'shriek', 'stunned', 'recover'],
    // No proxy: the Watcher entity (E09 part 3) mounts its own kinematic
    // capsule/body over the BaseActor; the mesh never collides (RF-131).
    collider: { kind: 'none' },
  },
  // E11 part 8 — second enemy (ENM-02), see docs/blender/enemigos/.
  'enemy.railhound': {
    url: '/models/enemies/railhound.glb',
    draco: true,
    source: 'blender-export',
    // ENM-02: full 6-clip FSM set (idle/run/brake/stalled/divert/alert), all
    // in place — the RailHound FSM drives translation along its rail. The
    // `LampFront` bone node anchors the frontal work beam; `Rail_Contact`
    // marks the base hitch point (rail top).
    animations: ['idle', 'run', 'brake', 'stalled', 'divert', 'alert'],
    // No proxy: the RailHound entity mounts its own kinematic body over the
    // BaseActor; the mesh never collides (RF-131, same as the watcher).
    collider: { kind: 'none' },
  },
  // E13 part 1 — third enemy (ENM-03), see docs/blender/enemigos/.
  'enemy.searchlight-turret': {
    url: '/models/enemies/searchlight-turret.glb',
    // 146 KB < 200 KB → draco off (ENM-03 prompt export rule).
    draco: false,
    source: 'blender-export',
    // NO clips: the sweep is procedural — the turret FSM rotates the
    // Object3D joints (`BaseYaw` yaw / `ArmPitch` pitch). `LensNode` is the
    // beam raycast origin (front-face center, forward +Z at export) and
    // `MotorHousing` anchors the absorbable media (~48 Hz) emitter.
    // No proxy: the SearchlightTurret entity mounts its own fixed body +
    // housing collider over the BaseActor (mesh never collides, RF-131).
    collider: { kind: 'none' },
  },
  // E15 part 3 — fourth enemy (ENM-04), see docs/blender/enemigos/.
  'enemy.spark-swarm': {
    url: '/models/enemies/spark-swarm.glb',
    // 142 KB < 200 KB → draco off (ENM-04 prompt export rule).
    draco: false,
    source: 'blender-export',
    // NO clips: the swarm is a floating anomaly — the FSM drives translation
    // (steering) and spins the `Ring_01..03` containment-ring holders
    // gyroscopically. `PlasmaNode` anchors the engine's plasma/arc/particle
    // VFX; `Claw_01..06` are the arc-flicker origins. Core only (1,792 tris).
    // No proxy: the SparkSwarm entity floats via its own kinematic body; the
    // mesh never collides (RF-131).
    collider: { kind: 'none' },
  },
  // E15 part 3 — Swarm dissipator prop (PROP-N8-04), see docs/blender/props/.
  'prop.n8.lightning-rod': {
    url: '/models/props/n8-lightning-rod.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N8-04: 12 m dissipator spire, origin at the base center. The
    // `CatchNode` empty sits centered in the Ø1.5 m catch ring at 4 m — the
    // swarm dissipation radius is measured from that anchor. No proxy: the
    // LightningRod entity mounts its own fixed body + base collider.
    collider: { kind: 'none' },
  },
  // E16 part 3 (issue #17) — Boss Phase-1 props (PROP-N8-01..03), see
  // docs/blender/props/. `prop.n8.pendulum` = perimeter 20 Hz EMITTER
  // (origin at the swing pivot; `SwingNode`/`EmitNode` anchors); 
  // `prop.n8.ring-regulator` = Phase-1 frequency RECEIVER (origin at the
  // base; `InjectionNode` marks the injection point); `prop.n8.ring-walkway`
  // = perimeter SERVICE ring (origin at ring center). No proxy: the pendulum
  // and regulator get their collision from the BOSS ENTITIES (issue #84):
  // the pendulum is a kinematicPosition body driven by the swing loop
  // (MolochPhase1), the regulator a fixed stator box on the boss ring
  // walkway (MolochPhase1/2). The service ring is visual-only level
  // geometry — walkable boss-ring collision is the RingWalkway carrier
  // entity (SPEC 08 §6).
  'prop.n8.pendulum': {
    url: '/models/props/n8-pendulum.glb',
    draco: true,
    source: 'blender-export',
    collider: { kind: 'none' },
  },
  'prop.n8.ring-regulator': {
    url: '/models/props/n8-ring-regulator.glb',
    draco: true,
    source: 'blender-export',
    collider: { kind: 'none' },
  },
  'prop.n8.ring-walkway': {
    url: '/models/props/n8-ring-walkway.glb',
    draco: true,
    source: 'blender-export',
    collider: { kind: 'none' },
  },
  // E10 part 7 — N2 hero props (PROP-N2-01..04) + GAME-06, see docs/blender/.
  'prop.n2.boiler': {
    url: '/models/props/n2-boiler.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N2-01: monumental boiler (Ø6 × 9 m) placed as hall BACKDROP sunk
    // into the north wall (x 203.5/209/214.5, z −12.5). The drum protrudes
    // ~3.4 m past the wall — INSIDE the player band — so each placement
    // carries a fitted disc proxy override in level-02 data (issue #84); the
    // functional PUZ-02-B boilers stay procedural gauges. Registry keeps
    // 'none' because the drum is sunk relative to a per-level wall.
    collider: { kind: 'none' },
  },
  'prop.n2.turbine': {
    url: '/models/props/n2-turbine.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N2-02: 20 m turbine wheel (origin at the axis center, 10.5 m above
    // the support base) against the north-east corner as backdrop. The wheel
    // disc stays collider-free (sliver near the wall, mostly above the 8 m
    // wall); the proxy covers ONLY the two support pillars (1.5×1.5×10 at
    // y −5.6, z ±2.25 in local space) so Juan cannot clip through them.
    collider: {
      kind: 'solid',
      verify: 'fit',
      shapes: [
        { type: 'box', halfExtents: [0.75, 5, 0.75], offset: [0, -5.6, -2.25] },
        { type: 'box', halfExtents: [0.75, 5, 0.75], offset: [0, -5.6, 2.25] },
      ],
    },
  },
  'prop.n2.piston': {
    url: '/models/props/n2-piston.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N2-03: PUZ-02-A piston platform (envelope deviation: deck 2×2×0.5
    // at the carrier size, origin at deck center). Mounted INSIDE the
    // KinematicCarrier body — the carrier's CuboidCollider (LEVEL_02_PISTONS
    // .size) is the only collision; rod/railings are visual (RF-131).
    collider: { kind: 'none' },
  },
  'prop.n2.master-valve': {
    url: '/models/props/n2-master-valve.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N2-04: PUZ-02-C valve BODY dressing on the summit's north edge
    // (front = +z at rotationY 0; the animated governor + alarm lamp stay
    // procedural in MasterValve.tsx). Pure dressing, no collider (RF-131,
    // same as the procedural body it replaces).
    collider: { kind: 'none' },
  },
  // E12 props task — N4 hero props (PROP-N4-01..03), see docs/blender/props/.
  'prop.n4.iron-tank': {
    url: '/models/props/n4-iron-tank.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N4-01: cast-iron pressure tank (Ø4 × 6 m, origin at the base
    // center) — tank-hall lab-maze dressing against the north/east walls
    // (two ground tanks + one stacked). Solid conservative box proxy (RF-131).
    collider: {
      kind: 'solid',
      verify: 'fit',
      shapes: [{ type: 'box', halfExtents: [2, 3.1, 2], offset: [0, 3.1, 0] }],
    },
  },
  'prop.n4.pressure-chamber': {
    url: '/models/props/n4-pressure-chamber.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N4-02: the PUZ-04-A sealed chamber VISUAL — rebuilds the exact
    // LEVEL_04_CHAMBER_WALLS boxes (square shell + three carved openings; the
    // prompt's Ø8 cylinder is a documented deviation, see the Blender script).
    // Collision stays on the puzzle's CuboidColliders (visual swap only —
    // water behavior and raycast results untouched), so no proxy (RF-131).
    collider: { kind: 'none' },
  },
  'prop.n4.hydraulic-panel': {
    url: '/models/props/n4-hydraulic-panel.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N4-03: PUZ-04-B valve-station control panel (2.4 × 0.7 × 2.2 m,
    // origin at the base center, front = glTF +Z at rotationY 0). Mounted at
    // the three stations (facing the lane approach); the run-loop lamp and
    // the receivers stay procedural. Solid conservative box proxy (RF-131).
    collider: {
      kind: 'solid',
      verify: 'fit',
      shapes: [{ type: 'box', halfExtents: [1.2, 1.0, 0.32], offset: [0, 1.0, 0.02] }],
    },
  },
  'game.lift-platform': {
    url: '/models/game/lift-platform.glb',
    draco: true,
    source: 'blender-export',
    // GAME-06: generic lift/receiver platform (origin at the deck's TOP-face
    // center). No N2 mechanism consumes it yet (SPEC 09 uses it from N8's
    // elevators onward) — the consuming KinematicCarrier mounts its own deck
    // collider, so the mesh is visual only, like prop.n1.funicular.
    collider: { kind: 'none' },
  },
  // E13 assets task — N5 hero props (PROP-N5-01/03/04), see docs/blender/props/.
  'prop.n5.searchlight': {
    url: '/models/props/n5-searchlight.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N5-01: the avenue reflector VISUAL mounted by ShadowCaster (tripod
    // ~1.4 m under the lamp head; joint hierarchy RoofPlate → TripodMount →
    // YawJoint → PitchYoke → ParabolicFocus → LensNode; the game yaw drives
    // the YawJoint node per frame). Background rooftop fixture — the level
    // walls/pole carry the physics, the mesh never collides (RF-131).
    collider: { kind: 'none' },
  },
  'prop.n5.tram': {
    url: '/models/props/n5-tram.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N5-03: the aerial tram CABIN (6 × 2.4 × 3.4 m incl. roof bogie,
    // origin at the cabin-base center; RailBogie marks the rail anchor).
    // PUZ-05-C: mounted INSIDE the KinematicCarrier — the carrier's deck
    // CuboidCollider is the only collision (prop.n1.funicular convention,
    // RF-131); BellowsDoors animate at the rear disembark.
    collider: { kind: 'none' },
  },
  'prop.n5.tram-station': {
    url: '/models/props/n5-tram-station.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N5-04: elevated boarding platform (12 m × 4 m deck top at 4 m,
    // origin at the column-base center, front = glTF +Z). Solid proxies over
    // the four support columns + the deck slab (fit: stairs/kiosk/marquise
    // dressing stays walk-through-safe; the deck IS reachable — the tram
    // disembarks there — so it must be solid, RF-131).
    collider: {
      kind: 'solid',
      verify: 'fit',
      shapes: [
        { type: 'box', halfExtents: [6, 0.1, 2], offset: [0, 3.9, 0] },
        { type: 'cylinder', radius: 0.3, halfHeight: 1.9, offset: [5.2, 1.9, 1.6] },
        { type: 'cylinder', radius: 0.3, halfHeight: 1.9, offset: [5.2, 1.9, -1.6] },
        { type: 'cylinder', radius: 0.3, halfHeight: 1.9, offset: [-5.2, 1.9, 1.6] },
        { type: 'cylinder', radius: 0.3, halfHeight: 1.9, offset: [-5.2, 1.9, -1.6] },
      ],
    },
  },
  // E14 part 3 — N6 hero props (PROP-N6-01..03), see docs/blender/props/.
  'prop.n6.box-seat': {
    url: '/models/props/n6-box-seat.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N6-01: PUZ-06-B mobile box — mounted INSIDE the KinematicCarrier
    // (prop.n1.funicular convention): the carrier's deck CuboidCollider is
    // the only collision; the balcony, dome and trolley are visual (RF-131).
    // `RailAnchor` marks the rail anchor (top trolley axle).
    collider: { kind: 'none' },
  },
  'prop.n6.resonator': {
    url: '/models/props/n6-resonator.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N6-02: the Resonator entity's housing (replaces the part-1
    // placeholder visuals). The inner FrequencyNode runtime owns targeting
    // and injection, the entity mounts the echo halo — the mesh itself never
    // collides (RF-131, same rule as game.node-coil). `EchoRing` is the node
    // the entity drives for the decaying echo glow; `InjectionNode` marks
    // the injection point in front of the strings.
    collider: { kind: 'none' },
  },
  'prop.n6.stage-rig': {
    url: '/models/props/n6-stage-rig.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N6-03: rotating-stage MECHANISM dressing (gear train Ø4.5/3.0/2.0,
    // module 0.125 — documented deviation, see the Blender script). The
    // rideable stage disc is the KinematicCarrier above it; the rig is
    // background dressing below the deck, so no proxy (RF-131).
    collider: { kind: 'none' },
  },
  // E16 part 1 (issue #17) — BOSS MOLOCH (ENM-05), see
  // docs/blender/enemigos/ENM-05-moloch.md. FIVE separate files: the core
  // (armillary sphere, erratic VISUAL rotation — never walkable) and the 4
  // ring-walkways (Ø18/32/46/60 as exported), each an individually
  // addressable glTF scene so the boss entity spins them independently.
  // Root nodes: `FUR_ENM_05_MolochCore` / `FUR_ENM_05_MolochRing_A..D`.
  // No proxy: the walkable ring collision is KinematicCarrier machinery
  // (SPEC 08 §6, Part 3) and the core is suspended over the arena — meshes
  // never collide (RF-131).
  'boss.moloch.core': {
    url: '/models/boss/moloch-core.glb',
    // 481 KB < 3 MB class budget, 6.5k tris < 40k prompt budget; not
    // Draco-compressed (generator export, E16 part 1).
    draco: false,
    source: 'blender-export',
    collider: { kind: 'none' },
  },
  'boss.moloch.ring-a': {
    url: '/models/boss/moloch-ring-a.glb',
    // 333 KB / 4.3k tris each (< 6k prompt budget per ring).
    draco: false,
    source: 'blender-export',
    collider: { kind: 'none' },
  },
  'boss.moloch.ring-b': {
    url: '/models/boss/moloch-ring-b.glb',
    draco: false,
    source: 'blender-export',
    collider: { kind: 'none' },
  },
  'boss.moloch.ring-c': {
    url: '/models/boss/moloch-ring-c.glb',
    draco: false,
    source: 'blender-export',
    collider: { kind: 'none' },
  },
  'boss.moloch.ring-d': {
    url: '/models/boss/moloch-ring-d.glb',
    draco: false,
    source: 'blender-export',
    collider: { kind: 'none' },
  },
  // E17 part 1 (issue #18) — N8 access-scene landmarks (HITO-05/08), see
  // docs/blender/hitos/. `landmark.obelisco` = the Chronometric Obelisk
  // (70 m portal needle, origin at the base center; `CrownSpin` pivot for
  // the armillary crown the engine rotates, `ClockFace_N/E/S/W` holders);
  // `landmark.babel-dome` = the Babel Dome ENVELOPE (Ø100 platform ring +
  // Ø90 shell + lantern + chains; origin at the platform-base center).
  // No proxy: both are backdrop composition — the access scene declares its
  // own collision (plaza slab, obelisk base box), and the dome platform
  // sits under the arena's own level floors (RF-131).
  'landmark.obelisco': {
    url: '/models/landmarks/obelisco.glb',
    draco: true,
    source: 'blender-export',
    collider: { kind: 'none' },
  },
  'landmark.babel-dome': {
    url: '/models/landmarks/babel-dome.glb',
    draco: true,
    source: 'blender-export',
    collider: { kind: 'none' },
  },
  // Issue #131 (RF-086) — the six remaining SPEC-09 landmarks (HITO-01/02/
  // 03/04/06/07), see docs/blender/hitos/. All are background/shell
  // composition (exteriors and skylines): no proxy colliders — the levels
  // that mount them declare their own physics (same convention as the
  // obelisco/babel-dome pair above).
  'landmark.kavanagh-moloch': {
    url: '/models/landmarks/kavanagh-moloch.glb',
    draco: true,
    source: 'blender-export',
    collider: { kind: 'none' },
  },
  'landmark.barolo-rotwang': {
    url: '/models/landmarks/barolo-rotwang.glb',
    draco: true,
    source: 'blender-export',
    collider: { kind: 'none' },
  },
  'landmark.usina': {
    url: '/models/landmarks/usina.glb',
    draco: true,
    source: 'blender-export',
    collider: { kind: 'none' },
  },
  'landmark.palacio-aguas': {
    url: '/models/landmarks/palacio-aguas.glb',
    draco: true,
    source: 'blender-export',
    collider: { kind: 'none' },
  },
  'landmark.molino-aereo': {
    url: '/models/landmarks/molino-aereo.glb',
    draco: true,
    source: 'blender-export',
    collider: { kind: 'none' },
  },
  'landmark.teatro-colon': {
    url: '/models/landmarks/teatro-colon.glb',
    draco: true,
    source: 'blender-export',
    collider: { kind: 'none' },
  },
  // E15 part 5 — N7 vertigo-art props (PROP-N7-01..04), see docs/blender/props/.
  'prop.n7.spiral-stairs': {
    url: '/models/props/n7-spiral-stairs.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N7-01: ONE helical module = 3/4 turn (270 deg) rising 8 m around
    // the Ø2.4 m core (origin at the core-axis base, Z = rotation axis at
    // export). Modules STACK: each stack level adds exactly (8 m, 270 deg),
    // so a stair run is N copies at position + rotation-y = level*270 deg.
    // 26 treads at 0.3 m rise (walkable, no jump). No proxy: level data
    // declares the walkable volumes (stairs collide via ramp/slab colliders,
    // SPEC 13 §2 — mesh never collides, RF-131).
    collider: { kind: 'none' },
  },
  'prop.n7.glass-walkway': {
    url: '/models/props/n7-glass-walkway.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N7-02: see-through glass walkway module 8.0 × 2.4 m, deck top at
    // +0.25 m over the origin (center of the base). Real transparency
    // (glTF alphaMode BLEND, alpha 0.35) — the void below must read. Ends
    // standardized (splice plates at x ±4) for chaining modules in line.
    // No proxy: walkability is a declared slab collider in level data.
    collider: { kind: 'none' },
  },
  'prop.n7.tesla-coil': {
    url: '/models/props/n7-tesla-coil.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N7-03: monumental Tesla coil, 6 m tall, origin at the base
    // center. `FieldNode` empty sits in the torus terminal center (z 5.6
    // local) — the GravityZone/arc anchor; `InjectionNode` floats in front
    // of the capacitor bank (absorb/inject point). No proxy: dressing; the
    // functional gravity zones are declared separately.
    collider: { kind: 'none' },
  },
  'prop.n7.pulse-emitter': {
    url: '/models/props/n7-pulse-emitter.glb',
    draco: true,
    source: 'blender-export',
    // PROP-N7-04: Varga's pulse emitter (PUZ-07-D objective), 4 × 3 × 2.5 m,
    // origin at the base center. `Regulator_01..03` empties pivot at each
    // handwheel (the 3 disconnection steps) with `InjectionNode_01..03` in
    // front; `CoreGlobe` sits in the glass-sphere center (the engine rotates
    // + lights the mechanical heart). No proxy: the lab floor/walls are
    // level-data colliders.
    collider: { kind: 'none' },
  },
} satisfies Record<string, ModelAssetDefinition>;

export type ModelAssetId = keyof typeof MODEL_ASSETS;

/**
 * Texturas sueltas. Vacío en el scaffolding: las texturas viajan embebidas
 * en los .glb de Blender. Decláralas aquí cuando uses texturas externas.
 */
export const TEXTURE_ASSETS = {} satisfies Record<string, TextureAssetDefinition>;

export type TextureAssetId = keyof typeof TEXTURE_ASSETS;

export function getModelAsset(id: ModelAssetId): ModelAssetDefinition {
  const asset = MODEL_ASSETS[id];
  if (!asset) throw new Error(`[assets-pipeline] asset de modelo desconocido: "${String(id)}"`);
  return asset;
}

export function listModelAssets(): ModelAssetDefinition[] {
  return Object.values(MODEL_ASSETS);
}

/** Collision proxy preset of a model (undefined = `kind: 'none'`). */
export function getColliderPreset(id: ModelAssetId): ColliderPreset | undefined {
  const def: ModelAssetDefinition = MODEL_ASSETS[id];
  return def.collider;
}
