/**
 * Boss MOLOCH-DEL-PLATA phase tunables (E16 / issue #17 — SPEC 08).
 *
 * All phase constants live here (SPEC 08 §5: "Todas las constantes de fase
 * en `core/config/boss.config.ts`"); the pure transition system
 * (`core/systems/bossPhases.ts`), the orchestration store
 * (`core/store/bossStore.ts`) and the entity (`entities/BossMoloch.tsx`)
 * consume this config without hardcoding values. Pure constants; no
 * three.js / React / Rapier dependencies (core/config stays leaf-level).
 *
 * Attack TIMERS here are the periodic heartbeat values only (how often an
 * attack may fire); the attack behaviors themselves are implemented in
 * E16 parts 3–5 and subscribe to the store's `boss:attack-fired` event.
 */

/** Canonical boss phase ids (SPEC 08 §2–§4). */
export type BossPhaseId = 'phase-1' | 'phase-2' | 'phase-3';

/** One data-driven periodic attack timer (empty behavior until parts 3–5). */
export interface BossAttackTimerConfig {
  /** Stable id, used as the `boss:attack-fired` payload key. */
  id: string;
  /** Seconds between firings while the owning phase is active. */
  periodS: number;
  /** Initial delay before the first firing (default: full period). */
  initialDelayS?: number;
}

/** Per-phase orchestration config (SPEC 08 §2–§4). */
export interface BossPhaseConfig {
  id: BossPhaseId;
  /** Tunable target duration (plan E16: F1 ~3 min, F2 ~4 min, F3 ~3 min). */
  targetDurationS: number;
  /**
   * Regulators the player must neutralize before the phase opens
   * (SPEC 08 §2: 4 primary; §3: 2 secondary; §3 needs none — the phase
   * ends via the absorb→invert→project sequence, implemented later).
   */
  regulators: number;
  /** Periodic attack timers owned by the phase (behaviors land parts 3–5). */
  attackTimers: readonly BossAttackTimerConfig[];
  /**
   * Arena Calibration Station whose capture anchors this phase for RF-074
   * retries (SPEC 08 §5: entrada → F1, central → F3). `null` phases share
   * the previous checkpoint (reaching the phase IS the checkpoint).
   */
  checkpointStationId: string | null;
}

export const BOSS_CONFIG = {
  phases: [
    {
      id: 'phase-1',
      targetDurationS: 180,
      regulators: 4,
      attackTimers: [
        // Heat-wave ring every 6 s ± 1 s (§2); vapor jets on a 5 s cycle.
        { id: 'heat-wave', periodS: 6 },
        { id: 'vapor-jets', periodS: 5 },
      ],
      checkpointStationId: 'st-n8-01',
    },
    {
      id: 'phase-2',
      targetDurationS: 240,
      regulators: 2,
      attackTimers: [
        // Rotating laser re-aim cadence; ring tilt oscillation heartbeat.
        // Duration balance (E16 part 6): `ring-tilt` fires every 16 s while
        // each firing plays ONE full 8 s tilt cycle (below) — 8 s tilted +
        // 8 s LEVEL REST between tilts, matching the documented cadence
        // (a plain 8 s period meant back-to-back tilts with no rest, which
        // both exhausted the rider and broke the comment's contract).
        { id: 'laser-sweep', periodS: 8 },
        { id: 'ring-tilt', periodS: 16, initialDelayS: 4 },
      ],
      // No dedicated station: retrying F2 replays from the arena entry.
      checkpointStationId: null,
    },
    {
      id: 'phase-3',
      targetDurationS: 180,
      regulators: 0,
      attackTimers: [
        // Heartbeat every 6 s → low-gravity window (§4, E15 gravity zones).
        { id: 'heartbeat', periodS: 6 },
      ],
      checkpointStationId: 'st-n8-02',
    },
  ] satisfies readonly BossPhaseConfig[],

  /**
   * CORE rotation (rad/s). Phase 1 is erratic (§2: 0.3–1.2 with 4 s random
   * ramps, VISUAL only — §6 rule 2); later phases slow it to the open
   * threshold (§2 apertura: 0.1 rad/s once regulators are braked).
   */
  core: {
    erraticMinRadPerS: 0.3,
    erraticMaxRadPerS: 1.2,
    erraticRampS: 4,
    openedRadPerS: 0.1,
  },

  /** Ring-walkway angular speed cap (SPEC 08 §6 rule 2: ≤ 0.12 rad/s). */
  ringSpeedCapRadPerS: 0.12,

  /**
   * PHASE-1 "La Resonancia del Vapor" attack + arena tunables (RF-070,
   * SPEC 08 §2 + §6). The attack ENTITIES consume this block; the pure math
   * lives in `core/systems/heatWave.ts` + `core/systems/hazardCycle.ts`.
   */
  phase1: {
    /**
     * Heat-wave rings (§2: every 6 s ± 1 s — the period is the
     * `heat-wave` attack timer above; damage 30 per contact is the
     * `heat-wave` harmony source in `harmony.config.ts`).
     * Jump window (§6 rule 5): band width ≥ speed × window so the wave
     * takes ≥ `jumpWindowS` to sweep any radius — jumpable with margin.
     */
    heatWave: {
      startRadiusM: 6, // ring-A inner edge / core footprint
      maxRadiusM: 34, // past the outer ring's far edge
      speedMPerS: 2.4,
      jumpWindowS: 0.35, // generous per §2 ("ventana generosa 0.25 s")
      minWidthM: 0.6, // ≥ 0.25 × speed floor (§6 rule 5)
      heightM: 0.4,
    },
    /** Simultaneous wave instances allowed (pool size, mesh budget). */
    heatWavePoolSize: 3,
    /**
     * Perimeter steam vents (§2: valves of the OUTER ring, 2 active at a
     * time, 5 s cycle, column Ø1 m, damage 20/s via the `steam-jet`
     * harmony source). Jets are DamageVolumes with staggered hazard-cycle
     * phases (pairs alternate: 0/90° ON for 2.5 s, 180/270° next).
     */
    steam: {
      radiusM: 30, // outer ring's far edge
      baseYM: 0.3,
      jetHeightM: 4.5,
      jetDiameterM: 1,
      cyclePeriodS: 5,
      activeS: 2.5,
    },
    /**
     * Perimeter pendulums (§2: 4, `prop.n8.pendulum`, stable 20 Hz LOW
     * emitters). Pivot radius/height are mount params for the entity;
     * absorbing the pendulum neutralizes it (emitter off).
     */
    pendulums: {
      pivotRadiusM: 14.5, // arm reach from the service-ring socket (r 12)
      pivotHeightM: 7,
      count: 4,
      swingAmplitudeRad: 0.35,
      swingPeriodS: 6,
    },
    /**
     * Ring regulators (§2: 4, `prop.n8.ring-regulator`, on the FIRST ring).
     * They are STATIC brake stators clamping the ring from a fixed support
     * frame (graybox-level decision: FrequencyNode targeting reads static
     * positions; documented in the conductor). Injecting 20 Hz LOW into
     * each destroys it → `boss:regulator-destroyed` → quota → the store's
     * phase transition + bridges opening.
     */
    regulators: {
      radiusM: 7.5, // ring A mid radius (walkway 6-9 m)
      baseYM: 0.3,
    },
    /**
     * SERVICE ring (PROP-N8-01, static, spans the A–B fall gap 9..13 m so
     * F1 reads as a walkable perimeter promenade; pendulums hang from its
     * outer-edge sockets).
     */
    serviceRing: {
      innerRadiusM: 9,
      outerRadiusM: 12,
      topYM: 0.3,
    },
  },

  /**
   * PHASE-2 "La Guardia de Cristal" attack + arena tunables (RF-071,
   * SPEC 08 §3). Consumed by `entities/MolochPhase2.tsx` (lasers, watchers,
   * tilt conductor, secondary regulators + side coils); the tilt math
   * composes into the `RingWalkway` carriers via `entities/bossRingMotion`.
   */
  phase2: {
    /**
     * CORE LASERS (§3: 2 rotating beams from the center, height 1.2 m,
     * 10°/s, damage 25/s — the `boss-laser` harmony source). Beams are REAL
     * raycasts: tilted rings and arena geometry STOP them (occlusion), so
     * hiding behind raised geometry breaks line-of-sight. Each
     * `laser-sweep` attack-timer firing REVERSES the sweep direction
     * (readable pattern change on the 8 s heartbeat).
     */
    lasers: {
      heightM: 1.2,
      sweepRadPerS: Math.PI / 18, // 10°/s
      /** Beam azimuths at mount (deg, from +X toward +Z): opposed pair. */
      startAnglesDeg: [0, 180],
      maxRangeM: 34, // past the outer ring's far edge
      /** Beam half-width for the capsule touch test, m. */
      hitRadiusM: 0.35,
    },
    /**
     * RING TILT (§3: up to 12°, 8 s oscillation — the `ring-tilt` attack
     * timer fires every 16 s (duration balance, E16 part 6) and each firing
     * plays ONE full tilt cycle on a new axis, leaving 8 s of LEVEL rest
     * between tilts). Below the 45°
     * controller slope max: riders do NOT slide (§6 rule 3); the carrier
     * ride machinery carries them vertically (test case: tilt mid-ring).
     */
    tilt: {
      maxAngleRad: (12 * Math.PI) / 180,
      periodS: 8,
      /** Tilt-axis azimuths (deg), cycled per firing. */
      axisAzimuthsDeg: [0, 90, 180, 270],
    },
    /**
     * WATCHERS (§3: 3 standard Vigías on the MIDDLE walkways). They ORBIT
     * with their host ring (positions track the rotating rings — the
     * `WatcherAutomaton` orbit extension) and ride the tilt (ground height
     * follows the tilted deck). Static FrequencyNode targeting does not
     * apply to them: their detection is live per frame.
     */
    watchers: {
      ringId: 'ring-c', // middle walkway (20–23 m band)
      radiusM: 21.5, // ring C mid radius
      deckTopYM: 0.3, // ring deck top (matches the carrier origin)
      anglesDeg: [30, 150, 270],
      /** Local patrol leg half-length along the tangent, m. */
      patrolLegHalfM: 2.5,
      /** Fair intro speed (SPEC 09 §N4 level-data override family). */
      patrolSpeedMps: 0.9,
      /**
       * NEUTRALIZATION CO-CONDITION (SPEC 08 §3 apertura: "2 reguladores
       * secundarios + 3 Vigías neutralizados/cegados ≥ 10 s"): ALL THREE
       * watchers must be simultaneously neutralized for this long before
       * the phase-3 transition may fire. Two routes count (issue #129): a
       * Diapasón pulse stun (5 s, `WATCHER_FSM_CONFIG.stunDurationS`,
       * chainable) and the DOME REFLECTOR blind (`phase2.reflectors` —
       * both reflectors flaring blinds all three at once, the intended
       * route). The diegetic entry plate (`level-08.sign.vigias`) teaches
       * it — no tutorial text.
       */
      neutralizeHoldS: 10,
    },
    /**
     * SECONDARY REGULATORS (§3: 2, on the middle ring B) — accept the ALTA
     * band; 2 accepted injections destroy them →
     * `bossStore.registerRegulatorDestroyed` → quota (config `phase2`
     * `regulators: 2`) → the phase-3 transition. Static mounts per the SAME
     * graybox decision as Phase 1 (frequency targeting reads static
     * snapshots; documented in the conductor).
     */
    regulators: {
      radiusM: 14.5, // ring B mid radius
      baseYM: 0.3,
      anglesDeg: [90, 270],
    },
    /**
     * SIDE COILS (§3 "bobinas laterales (alta)"): 2 ALTA-band EMITTERS on
     * ring C; the player absorbs their sample and injects it into the
     * regulators. `housing: 'coil'` reuses the GAME-04 coil prop.
     */
    coils: {
      radiusM: 21.5, // ring C mid radius (opposite the regulators)
      baseYM: 0.9,
      anglesDeg: [0, 180],
      hz: 96,
    },
    /**
     * SPARK SWARMS (issue #130 — SPEC 07 §4/§5 table: N8 "0 (+2 en F2)",
     * GDD §7.4: swarms in "Niveles 7 y 8"). 2 anomalies mounted ONCE by
     * `MolochPhase2` for the whole phase-2 beat: they spawn on the phase-2
     * entry (the conductor renders only while `bossStore.phase === 'phase-2'`)
     * and despawn on the phase change / defeat (unmount). They behave like
     * the N7 swarms (hunt filled alta slots / active alta emitters; 4.5 m/s
     * top speed, 30 per contact — `SPARK_SWARM_CONFIG`; rod-free arena, so
     * the only answers are the discard or the ring geometry). Spawn bases
     * are opposed mid-arena quadrants (r ≈ 17 m, over the B–C fall gap):
     * each entity hovers `SPARK_SWARM_CONFIG.hoverHeightM` above its base.
     * No Balanza modifier (§6: the swarm row is never balance-gated).
     */
    swarms: {
      /** Spawn base positions, world space (m). */
      positionsM: [
        [12, 0.3, -12],
        [-12, 0.3, 12],
      ] as [number, number, number][],
    },
    /**
     * DOME REFLECTORS (issue #129 — SPEC 08 §3 / GDD §8: "cegar a los
     * autómatas manipulando los reflectores de la cúpula"): 2 reused
     * `prop.n5.searchlight` reflectors mounted on opposed dome columns over
     * the OUTER walkway (ring D band) — graybox static mounts (same
     * frequency-targeting decision as regulators/coils). Each accepts an
     * ALTA injection (sample from the side coils) and flares for
     * `flareDurationS`; while at least `requiredLit` flare at once, ALL
     * THREE watchers are BLINDED — which feeds the SAME neutralization hold
     * as a Diapasón stun (SPEC 08 §3 apertura: "neutralizados/CEGADOS
     * ≥ 10 s"). The store tracks the flares; the pure decay/cover rules
     * live in `core/systems/bossReflectors.ts`. Feasibility (replaces the
     * unreachable simultaneous-stun hold, issue #129): inject reflector A,
     * cross ~half the arena (≤ 8 s at run speed), inject B — the 16 s flare
     * window comfortably covers the 10 s hold; re-injection re-arms (the
     * coil sample is reusable). The entry plate (`level-08.sign.vigias`)
     * teaches it diegetically.
     */
    reflectors: {
      radiusM: 27, // over the outer walkway (ring D inner edge)
      baseYM: 1.1, // pedestal top; receiver node rides higher
      anglesDeg: [45, 225],
      /** Seconds one injection keeps a reflector flaring (blind window). */
      flareDurationS: 16,
      /** Reflectors that must flare SIMULTANEOUSLY to blind the watchers. */
      requiredLit: 2,
    },
  },

  /**
   * PHASE-3 "El Pulso de Diez Horas" beat tunables (RF-072 / RF-073, SPEC 08
   * §4 — E16 part 5). Consumed by `entities/MolochPhase3.tsx`; the pure beat
   * + sequence rules live in `core/systems/bossPhase3.ts`.
   */
  phase3: {
    /**
     * BEAT WINDOWS per `heartbeat` firing (§4): the inverted-gravity pulse
     * lasts 3 s; the chaotic frequency is absorbable for 2 s after the
     * beat (§4: "solo durante la ventana de latido"). Backlash gravity is
     * the wrong-order punishment's extra inverted stretch (2 s).
     */
    pulse: { pulseDurationS: 3, absorbWindowS: 2, backlashGravityS: 2 },
    /**
     * PULSE GRAVITY ZONE (arena-wide, §4 "invierte la gravedad local de la
     * arena"): a cylinder over the whole arena that registers into the E15
     * gravity-zone registry (reuse — `core/systems/gravityZones.ts` + the
     * Player probe). The zones are NOT sign-inverted (issue #132 — SPEC 08
     * §6 rule 6: F3 never requires ceiling walking): they hold gravity at
     * 0.3× while the conductor publishes the rule-6 upward impulse
     * (`upwardImpulseScale` × base gravity) through
     * `playerRuntime.upwardImpulseMps2`, soft-capped at
     * `upwardImpulseCeilingYM` so the float toward the Heart stays legible
     * and bounded. Higher priority than the base zone; the backlash zone
     * outranks it.
     */
    pulseZone: {
      radiusM: 40,
      baseYM: -6,
      heightM: 60,
      scale: 0.3, // §6 rule 6: 0.3× during the pulse
      priority: 10,
      backlashPriority: 20,
      /** §6 rule 6: upward impulse equivalent to −0.5× of base gravity. */
      upwardImpulseScale: 0.5,
      /** Soft cap (m): the impulse shuts off above this capsule height. */
      upwardImpulseCeilingYM: 10,
    },
    /**
     * HEART NODES: the chaotic emitter (white, out-of-band sample — §4
     * "muestra blanca, fuera de banda"; 133 Hz sits above the alta ceiling
     * of 120) and the victory receptor mounted at the suspended core.
     * `emitterRangeM` reaches the central platform from core height.
     */
    heart: {
      emitterId: 'boss.heart-chaos',
      receptorId: 'boss.heart-receptor',
      coreHeightM: 7, // matches BossMoloch default coreHeight
      emitterHeightM: 8.5,
      receptorHeightM: 4.5,
      chaoticHz: 133,
      emitterRangeM: 16,
      receptorRangeM: 14,
      /** Core pulsation amplitude (§4: 1.2 m on the Ø12 core → 0.1 scale). */
      pulseScaleAmplitude: 0.1,
    },
    /**
     * CENTRAL STATION (RF-073 marks): the st-n8-02 position from
     * `level-08.data.ts` (kept here as the sequence's single tuning point —
     * the marks + invert-radius read it). The 3-step order is taught by
     * geometric marks (inward arrows / flip arrows / outward burst), no text.
     */
    station: {
      positionM: [2.5, 0.1, 2] as [number, number, number],
      /** Radius (m, plan view) where the invert toggle credits step 2. */
      invertRadiusM: 5,
      marksHeightM: 3.2,
    },
    /**
     * BACKLASH (§4 "contragolpe"): a massive heat wave (same family and
     * damage source as the F1 wave — 30 per contact, non-lethal) plus the
     * extra inverted-gravity stretch. Still obeys the §6 rule 5 jump-window
     * contract (width ≥ speed × window).
     */
    backlash: {
      wave: {
        startRadiusM: 2,
        maxRadiusM: 40,
        speedMPerS: 5,
        jumpWindowS: 0.35,
        minWidthM: 2,
        heightM: 1.2,
      },
    },
  },

  /**
   * F3 EXPRESSIONIST POST-PROCESS OVERRIDE (SPEC 08 §4: "B/N de alto
   * contraste con destellos rojos y dorados" — E16 part 6). Consumed by the
   * scene-side `MolochF3Override` custom composer effect; active ONLY while
   * `bossStore` is in phase-3 and not yet defeated (pure gate:
   * `isF3OverrideActive` in `core/systems/bossPhases.ts`, store selector
   * `selectBossF3OverrideActive`). Requires the quality preset's
   * post-processing to be enabled (the effect lives in the shared composer).
   */
  f3Override: {
    /** B/W ramp duration on phase entry AND fade-out on exit/defeat (s). */
    transitionS: 1.2,
    /** High-contrast curve: contrast pivot 0.5 applied to the luminance. */
    contrast: 1.9,
    /** Crushed blacks (expressionist chiaroscuro): subtract-then-expand floor. */
    blackFloor: 0.04,
    /** Heartbeat flash peak blend (0..1 toward the flash color). */
    flashIntensity: 0.5,
    /** Seconds for one heartbeat flash to decay back to zero. */
    flashDecayS: 0.9,
    /** §4 accent palette: red + gold destellos, alternating per beat. */
    redHex: '#ff2a1e',
    goldHex: '#d9a441',
  },

  /**
   * RING WALKWAYS (SPEC 08 §1/§6): radii per the ENM-05 §6 reconciliation
   * (4 m clear gaps; constant 3 m band) and the signed carrier speeds
   * (≤ `ringSpeedCapRadPerS`, alternating directions). Both the boss ring
   * visuals and the `RingWalkway` carrier entities consume THIS table —
   * one source of truth for the dance.
   */
  rings: [
    { id: 'ring-a', innerRadiusM: 6, outerRadiusM: 9, speedRadPerS: 0.12 },
    { id: 'ring-b', innerRadiusM: 13, outerRadiusM: 16, speedRadPerS: -0.08 },
    { id: 'ring-c', innerRadiusM: 20, outerRadiusM: 23, speedRadPerS: 0.06 },
    { id: 'ring-d', innerRadiusM: 27, outerRadiusM: 30, speedRadPerS: -0.05 },
  ],
} as const;

/** Ordered phase list (index = progression order). */
export const BOSS_PHASES: readonly BossPhaseConfig[] = BOSS_CONFIG.phases;

/** Look up a phase config by id (throws on unknown id — config error). */
export function getBossPhase(id: BossPhaseId): BossPhaseConfig {
  const phase = BOSS_PHASES.find((entry) => entry.id === id);
  if (!phase) throw new Error(`Unknown boss phase: ${id}`);
  return phase;
}

/** Progression order of a phase id (0-based). */
export function bossPhaseIndex(id: BossPhaseId): number {
  return BOSS_PHASES.findIndex((entry) => entry.id === id);
}

/** The phase a captured arena station anchors (RF-074), or `null`. */
export function bossPhaseForStation(stationId: string): BossPhaseId | null {
  const phase = BOSS_PHASES.find((entry) => entry.checkpointStationId === stationId);
  return phase ? phase.id : null;
}
