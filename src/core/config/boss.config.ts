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
      checkpointStationId: 'st-arena-entry',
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
      checkpointStationId: 'st-arena-central',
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
