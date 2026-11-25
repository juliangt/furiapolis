/**
 * Resonance conduits (E14 / issue #15 part 3, SPEC 09 §N6) — the PURE
 * mapping from chain-controller results to conduit glow: the conduit run
 * between consecutive resonators in the required order is the level's
 * spatial ORDER HINT, readable in Visión Esquemática (and subtly in PBR).
 *
 * Segment i connects the resonators at order positions i and i+1. A
 * correct-order echo at position k lights the flow UP TO that resonator:
 * the segment INTO position k confirms the step just taken. So after the
 * echo at position k the first k segments glow — the next dark segment
 * (k → k+1) literally points at the resonator to inject next. Success opens
 * the whole run; a fail (wrong order / timeout) dims everything (the scene
 * cancels the echoes — the dimming IS the reset feedback, together with the
 * collapsing rings).
 *
 * Zero three.js / React / bus imports — pure functions, state held by the
 * caller (same convention as `resonanceChain.ts`). The scene component
 * (`scene/ResonanceConduits.tsx`) subscribes to the chain bus events and
 * renders the levels this module returns.
 */

/** Why the conduits went dark (mirrors the chain fail reasons). */
export type ConduitFailReason = 'wrong-order' | 'timeout';

/** Caller-held conduit state (lives in the scene component; never persisted). */
export interface ResonanceConduitState {
  /** Total segments (chain length − 1). */
  readonly segmentCount: number;
  /** Leading segments currently lit (0..segmentCount). */
  litSegments: number;
  /**
   * Visual phase: `dark` (idle/reset), `flowing` (partial chain engaged),
   * `open` (chain solved — full run lit), `failed` (reset feedback flash;
   * the caller moves back to `dark` when the flash ends).
   */
  phase: 'dark' | 'flowing' | 'open' | 'failed';
}

/** Build the conduit state for a chain of `segmentCount` segments. */
export function createResonanceConduits(segmentCount: number): ResonanceConduitState {
  if (segmentCount < 1) {
    throw new Error('ResonanceConduits: a chain needs at least one segment (2 resonators)');
  }
  return { segmentCount, litSegments: 0, phase: 'dark' };
}

/**
 * A correct-order echo landed at 0-based chain position `orderIndex` (from
 * `chain:progress`). Lights the segments up to that resonator, monotonically
 * (a refresh can never un-light the run).
 */
export function noteConduitProgress(state: ResonanceConduitState, orderIndex: number): void {
  if (state.phase === 'open') return; // Latched open (RF-087 family).
  const lit = Math.min(orderIndex, state.segmentCount);
  if (lit > state.litSegments) state.litSegments = lit;
  state.phase = 'flowing';
}

/** Every conduit lit — the chain is solved (from `chain:success`). */
export function noteConduitSuccess(state: ResonanceConduitState): void {
  state.litSegments = state.segmentCount;
  state.phase = 'open';
}

/**
 * Chain failed (wrong order or timeout): the whole run dims — the reset
 * feedback. The caller decides when the `failed` flash settles back to
 * `dark` (same glow levels either way).
 */
export function noteConduitFail(state: ResonanceConduitState, _reason: ConduitFailReason): void {
  if (state.phase === 'open') return; // Latched open (RF-087 family).
  state.litSegments = 0;
  state.phase = 'failed';
}

/** Explicit re-arm (conductor reset semantics): back to the dark idle. */
export function resetResonanceConduits(state: ResonanceConduitState): void {
  if (state.phase === 'open') return;
  state.litSegments = 0;
  state.phase = 'dark';
}

/**
 * Per-segment glow levels in 0..1 (1 = lit). Segment i is lit when
 * `litSegments > i`. The renderer lerps material intensity toward these.
 */
export function conduitGlowLevels(state: ResonanceConduitState): number[] {
  return Array.from({ length: state.segmentCount }, (_, i) => (i < state.litSegments ? 1 : 0));
}
