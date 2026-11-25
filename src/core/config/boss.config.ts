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
        { id: 'laser-sweep', periodS: 8 },
        { id: 'ring-tilt', periodS: 8, initialDelayS: 4 },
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
