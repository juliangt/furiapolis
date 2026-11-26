/**
 * Pure Spark Swarm FSM transition table + target selection — SPEC 07 §4
 * (E15 part 3, issue #16).
 *
 * Zero three.js / React / Rapier imports; rules only (core never imports
 * upward), same contract as `railhoundFsm.ts` / `turretFsm.ts`: the entity
 * (`entities/SparkSwarm.tsx`) gathers per-frame inputs (high-source
 * candidates, player slot state, rod armed flags — all as plain numbers),
 * calls `selectSwarmTarget` + `stepSparkSwarmFsm` and APPLIES the result —
 * steering, visuals and the damage-registry write live on the entity side.
 *
 * The swarm is an EMERGENT anomaly, not a hunter: it has no player
 * detection at all (SPEC 07 §4 "no patrulla ni detecta al jugador:
 * detecta frecuencia alta"). Everything hangs off ONE question — which
 * high-frequency source is loudest/closest right now:
 *
 *   wander → seek     a high source enters the detection radius
 *   seek   → seek     target changes (priority re-evaluated every frame)
 *   seek   → discharge the target is inside the contact radius (damage is
 *                      applied by the harmony store's electric path — 30 per
 *                      contact, 1 s re-application cooldown owned by the
 *                      store, SPEC 05 §1.1)
 *   discharge → seek    the 1 s recoil expires; the swarm re-seeks (if no
 *                      source remains it falls back to wander via the
 *                      target=null rule below)
 *
 * (The lightning rod is NOT a chased source: SPEC 07 §4 enumerates the
 * hunted fuentes de alta frecuencia exhaustively — filled alta slots and
 * ACTIVE COILS. The rod neutralizes by CONTACT — "a menos de 2 m del
 * pararrayos activo se descarga y desaparece" — the entity-side
 * `rodDissipateEdge` below, so the player ATTRACTS the swarm to the rod
 * (baiting it while hunted); the rod never pulls on its own. Making the
 * rod a rank-0 chased source self-cleared level-07's PUZ-07-C corridor
 * within seconds of mount — review finding, issue #16.)
 *
 * Target priority (machinery before the player's own slots; nearest wins
 * inside a class):
 *
 *   1. active alta-band emitter (damaged coils)
 *   2. the player's filled alta slot — ONLY when at least one slot holds a
 *      filled `alta` sample (RF-064: empty high slots → the swarm IGNORES
 *      the player; the neutralization "① vaciar las ranuras altas con
 *      Descartar muestra, RF-058" is exactly this rule firing)
 *
 * All functions are pure: explicit inputs, explicit outputs, no module-level
 * state.
 */

import { SPARK_SWARM_CONFIG } from '../config';

/** Literal id of the player candidate (selector output `id`). */
export const SPARK_SWARM_FSM_TARGET_PLAYER = 'player';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * FSM states (SPEC 07 §4: wander → seek → discharge → die + the §5 pulse
 * stun, issue #115: "Aturdible por Pulso: sí (5 s)").
 */
export type SparkSwarmFsmStateId = 'wander' | 'seek' | 'discharge' | 'die' | 'stunned';

/** Full FSM state: the id, its timer and the recoil clock. */
export interface SparkSwarmFsmState {
  state: SparkSwarmFsmStateId;
  /** Seconds accumulated in the CURRENT state (reset on every transition). */
  stateTimeS: number;
  /**
   * Remaining discharge recoil (s). Runs down while in `discharge` and gates
   * the return to `seek` (the spec's 1 s recharge between contacts).
   */
  recoilRemainingS: number;
}

/** Kind of high-frequency source the swarm is tracking. */
export type SparkSwarmTargetKind = 'emitter' | 'player';

/** A selected high-frequency source (plain numbers — entity maps its world). */
export interface SparkSwarmTarget {
  kind: SparkSwarmTargetKind;
  /** Source id (emitter id / the literal 'player'). */
  id: string;
  x: number;
  y: number;
  z: number;
}

/**
 * One high-source candidate gathered by the entity for this frame. Armed
 * lightning rods are deliberately NOT candidates: the rod is a contact
 * trap (`rodDissipateEdge`), not a chased source (SPEC 07 §4).
 */
export interface SparkSwarmCandidate {
  kind: SparkSwarmTargetKind;
  id: string;
  x: number;
  y: number;
  z: number;
}

/** Per-frame inputs gathered by the entity. */
export interface SparkSwarmFsmInputs {
  /** Selected target this frame (null = no high source in range). */
  target: SparkSwarmTarget | null;
  /** EDGE: the tracked target is inside the contact radius this frame. */
  contactEdge: boolean;
  /** EDGE: an ARMED rod is inside the dissipation radius this frame. */
  rodDissipateEdge: boolean;
  /**
   * EDGE: a resonance pulse landed within its radius this frame (one-frame
   * edge from the bus; the entity resolves the radius). Stuns the swarm
   * for `SPARK_SWARM_CONFIG.pulseStunDurationS` (issue #115).
   */
  pulseStunEdge: boolean;
}

/** Initial FSM state (mount): aimless wander. */
export function createSparkSwarmFsmState(): SparkSwarmFsmState {
  return { state: 'wander', stateTimeS: 0, recoilRemainingS: 0 };
}

/**
 * Respawn reset (SPEC 07 §0: "tras el respawn del jugador, todos los
 * enemigos vuelven a patrulla" — for the swarm, `wander`). Any live state
 * (`seek` | `discharge`) returns to aimless wander; a dissipated swarm
 * (`die`) STAYS dead — the rod kill is terminal, respawn does not
 * resurrect it.
 */
export function resetSparkSwarmFsm(previous: SparkSwarmFsmState): SparkSwarmFsmState {
  if (previous.state === 'die') return previous;
  return createSparkSwarmFsmState();
}

// ---------------------------------------------------------------------------
// Target selection
// ---------------------------------------------------------------------------

/** Squared distance helper (selection only compares, never needs sqrt). */
function dist2(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  const dz = az - bz;
  return dx * dx + dy * dy + dz * dz;
}

/** Priority of a candidate class: emitter 0 < player 1. */
function candidateRank(kind: SparkSwarmTargetKind): number {
  return kind === 'emitter' ? 0 : 1;
}

/**
 * Pick the swarm's target from this frame's candidates.
 *
 * Rules (documented above): filter to (alta emitters | the player ONLY
 * when `playerHasHighSlot`), keep candidates inside the 18 m detection
 * radius, then pick by class rank and, within a class, by proximity.
 * Returns null when nothing qualifies → the FSM stays in wander.
 */
export function selectSwarmTarget(
  swarm: { x: number; y: number; z: number },
  candidates: readonly SparkSwarmCandidate[],
  playerHasHighSlot: boolean,
): SparkSwarmTarget | null {
  const reach2 = SPARK_SWARM_CONFIG.detectionRangeM * SPARK_SWARM_CONFIG.detectionRangeM;
  let best: SparkSwarmCandidate | null = null;
  let bestRank = Number.POSITIVE_INFINITY;
  let bestD2 = Number.POSITIVE_INFINITY;
  for (const c of candidates) {
    // RF-064: the player without a filled alta slot does not exist for the
    // swarm. (Lightning rods never arrive here — not a chased source.)
    if (c.kind === 'player' && !playerHasHighSlot) continue;
    const d2 = dist2(swarm.x, swarm.y, swarm.z, c.x, c.y, c.z);
    if (d2 > reach2) continue;
    const rank = candidateRank(c.kind);
    if (rank < bestRank || (rank === bestRank && d2 < bestD2)) {
      best = c;
      bestRank = rank;
      bestD2 = d2;
    }
  }
  if (!best) return null;
  return { kind: best.kind, id: best.id, x: best.x, y: best.y, z: best.z };
}

// ---------------------------------------------------------------------------
// Transition table
// ---------------------------------------------------------------------------

/**
 * Advance the FSM one frame. Returns a NEW state object (the caller stores
 * it in a ref — the entity never copies fields back).
 *
 * The rod dissipation edge outranks everything (SPEC 07 §4: contact with an
 * armed rod within 2 m → "se descarga y desaparece" — terminal). The
 * resonance-pulse stun ranks just below it (SPEC 07 §5, issue #115):
 * `stunned` holds the swarm in place — no seeking, no discharge, no contact
 * damage — for `pulseStunDurationS`, then it falls back to `wander` (the
 * stun resets the hunt: a re-armed pulse re-stuns from there). In
 * `wander` there is no contact tracking (nothing to contact without a
 * target) — the armed rod is still checked there: it is a contact TRAP on
 * the swarm's path, not a chased source, so drifting into it dissipates.
 */
export function stepSparkSwarmFsm(
  current: SparkSwarmFsmState,
  inputs: SparkSwarmFsmInputs,
  deltaS: number,
): SparkSwarmFsmState {
  if (current.state === 'die') return current;
  if (inputs.rodDissipateEdge) {
    return { state: 'die', stateTimeS: 0, recoilRemainingS: 0 };
  }
  // Pulse stun: from any live state, terminal-free (issue #115). An edge
  // DURING stun re-arms the window (the pulse is an area effect).
  if (inputs.pulseStunEdge) {
    return {
      state: 'stunned',
      stateTimeS: 0,
      recoilRemainingS: SPARK_SWARM_CONFIG.pulseStunDurationS,
    };
  }

  switch (current.state) {
    case 'stunned': {
      // The stun clock lives in `recoilRemainingS` (same hold-still
      // semantics as the discharge recoil). Expired → aimless wander.
      const remainingS = Math.max(0, current.recoilRemainingS - deltaS);
      if (remainingS <= 0) {
        return { state: 'wander', stateTimeS: 0, recoilRemainingS: 0 };
      }
      return { ...current, stateTimeS: current.stateTimeS + deltaS, recoilRemainingS: remainingS };
    }

    case 'wander': {
      if (inputs.target) {
        return { state: 'seek', stateTimeS: 0, recoilRemainingS: 0 };
      }
      return { ...current, stateTimeS: current.stateTimeS + deltaS };
    }

    case 'seek': {
      if (inputs.contactEdge) {
        return {
          state: 'discharge',
          stateTimeS: 0,
          recoilRemainingS: SPARK_SWARM_CONFIG.dischargeRecoilS,
        };
      }
      // Source gone (discarded slot, deactivated coil, disarmed rod):
      // nothing left to hunt → back to aimless wander (SPEC 07 §4: the
      // swarm has no memory — it only ever chases live high sources).
      if (!inputs.target) {
        return { state: 'wander', stateTimeS: 0, recoilRemainingS: 0 };
      }
      return { ...current, stateTimeS: current.stateTimeS + deltaS };
    }

    case 'discharge': {
      const recoil = Math.max(0, current.recoilRemainingS - deltaS);
      if (recoil <= 0) {
        // Re-seek: the frame's fresh target decides seek vs wander.
        return inputs.target
          ? { state: 'seek', stateTimeS: 0, recoilRemainingS: 0 }
          : { state: 'wander', stateTimeS: 0, recoilRemainingS: 0 };
      }
      return { ...current, stateTimeS: current.stateTimeS + deltaS, recoilRemainingS: recoil };
    }
  }
}

// ---------------------------------------------------------------------------
// Presentation helpers
// ---------------------------------------------------------------------------

/**
 * Steering speed for the current state (m/s): seek chases at the spec's
 * 4.5, wander drifts slowly. `discharge` holds still (recoil), `stunned`
 * is frozen by the pulse (issue #115) and `die` is gone — all return 0.
 */
export function swarmSteeringSpeedMps(state: SparkSwarmFsmStateId): number {
  switch (state) {
    case 'seek':
      return SPARK_SWARM_CONFIG.seekSpeedMps;
    case 'wander':
      return SPARK_SWARM_CONFIG.wanderSpeedMps;
    case 'discharge':
    case 'stunned':
    case 'die':
      return 0;
  }
}
