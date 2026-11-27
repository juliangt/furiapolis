import type { ReticleState } from './targeting';

/**
 * Contextual HUD action legend resolution (issue #185).
 *
 * The old tool-mode strip permanently highlighted `absorb` because no
 * gameplay system ever calls `setMode()` — all four Diapasón operations are
 * bound directly to LMB/RMB/Q/R (SPEC 03 §3). This module replaces the
 * "current mode" concept with a per-action contextual state derived from the
 * targeting snapshot and the tool store slices.
 *
 * Pure resolution only: the caller (UI, on change-only subscription ticks)
 * supplies the current snapshot slices; no three.js / React / store imports
 * beyond the structural types (core stays leaf-level, dependency invariant).
 */

/** The four Diapasón operations, in legend display order (SPEC 03 §3). */
export type LegendActionId = 'absorb' | 'inject' | 'invert' | 'pulse';

/**
 * Per-action legend state:
 * - `ready`: contextually valid RIGHT NOW (highlighted) — hovering a
 *   compatible target / a sample to invert / pulse charged and stable.
 * - `active`: the action is in progress (channeling capture, inject cast,
 *   pulse charge).
 * - `idle`: bound and visible but not currently applicable.
 * - `locked`: the Diapasón is shriek-locked (SPEC 03 §5) — everything grays.
 */
export type LegendActionState = 'ready' | 'active' | 'idle' | 'locked';

/** One legend entry: the action id plus its resolved state. */
export interface LegendActionEntry {
  id: LegendActionId;
  state: LegendActionState;
}

/** Inputs for `resolveActionLegend` (snapshot slices, no store imports). */
export interface ActionLegendInput {
  /** Reticle state from the targeting snapshot (`idle/hovering/...`). */
  targetingState: ReticleState;
  /** Kind of the current target, `null` when idle. */
  targetKind: 'emitter' | 'receiver' | null;
  /** Diapasón shriek lock active (SPEC 03 §5 "Bloqueo"). */
  toolLocked: boolean;
  /** Absorb capture channeling on the current target. */
  capturing: boolean;
  /** Inject cast in flight on the current target. */
  injecting: boolean;
  /** Resonance Pulse charge hold in progress. */
  pulseCharging: boolean;
  /** Active slot holds a sample (invert needs something to invert). */
  activeSlotFilled: boolean;
  /**
   * Pulse available: internal cooldown elapsed AND stability above the
   * pulse cost. Computed by the caller (cooldown lives in the scene frame).
   */
  pulseReady: boolean;
}

export type ActionLegend = readonly [LegendActionEntry, LegendActionEntry, LegendActionEntry, LegendActionEntry];

/** A hovering target of the given kind is actionable. */
function hoveringKind(targetingState: ReticleState, targetKind: 'emitter' | 'receiver' | null, kind: 'emitter' | 'receiver'): boolean {
  return targetingState === 'hovering' && targetKind === kind;
}

/**
 * Resolve the four legend entries, in display order
 * absorb → inject → invert → pulse. Deterministic and allocation-light
 * (returns a fresh array of 4 small objects — event-rate only, never per
 * frame).
 */
export function resolveActionLegend(input: ActionLegendInput): ActionLegend {
  // Shriek lock grays out the whole Diapasón (SPEC 03 §5): no action is
  // usable, so the legend shows everything locked.
  if (input.toolLocked) {
    return [
      { id: 'absorb', state: 'locked' },
      { id: 'inject', state: 'locked' },
      { id: 'invert', state: 'locked' },
      { id: 'pulse', state: 'locked' },
    ];
  }
  return [
    {
      id: 'absorb',
      state: input.capturing
        ? 'active'
        : hoveringKind(input.targetingState, input.targetKind, 'emitter')
          ? 'ready'
          : 'idle',
    },
    {
      id: 'inject',
      state: input.injecting
        ? 'active'
        : hoveringKind(input.targetingState, input.targetKind, 'receiver')
          ? 'ready'
          : 'idle',
    },
    { id: 'invert', state: input.activeSlotFilled ? 'ready' : 'idle' },
    {
      id: 'pulse',
      state: input.pulseCharging ? 'active' : input.pulseReady ? 'ready' : 'idle',
    },
  ];
}
