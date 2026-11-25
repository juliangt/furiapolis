import { gameEvents } from '@/core/events';
import type { Band, Vec3 } from '@/core/config';
import { cancelEcho, startEcho, tickEcho, type EchoState } from './resonatorEcho';

/**
 * Resonator runtime + registry — E14 / issue #15 part 1 (SPEC 09 §N6).
 *
 * Same module-level-map pattern as `frequencyNodeRuntime.ts`: mutable
 * per-node runtime objects keyed by id, static registration on mount/unmount,
 * zero per-frame allocation. The Resonator itself COMPOSES a `FrequencyNode`
 * receiver (so targeting/absorb/inject work untouched — the injection
 * pipeline validates against `frequencyNodeRegistry`); this registry adds
 * the echo state Part 2's chain controller reads.
 *
 * State surface for external logic (chain controller, Part 2):
 * - `getResonator(id)` / `getResonators()` — echo lives in `runtime.echo`.
 * - `startResonatorEcho(id, durationS?)` — usually driven internally by the
 *   accepted `frequency:injected` event, exported for tests/bridges.
 * - `cancelResonatorEcho(id)` — wrong-order reset (Part 2), emits
 *   `resonator:echo-cancelled`.
 * - Lifecycle events: `resonator:echo-started` / `resonator:echo-expired` /
 *   `resonator:echo-cancelled` — the controller subscribes; nothing polls.
 */

/** Mutable per-resonator runtime state + declarative definition snapshot. */
export interface ResonatorRuntime {
  readonly id: string;
  /** Accepted bands (primary first — drives ring color and the echo tone). */
  readonly bands: readonly Band[];
  /** Spawn position (chain controllers may need ordering hints). */
  readonly position: Vec3;
  /** Echo lifecycle state (pure math in `resonatorEcho.ts`). */
  readonly echo: EchoState;
}

/** Module map keyed by resonator id (mount/unmount only — never per frame). */
export const resonatorRegistry = new Map<string, ResonatorRuntime>();

/** Look up a registered resonator's runtime by id. */
export function getResonator(id: string): ResonatorRuntime | undefined {
  return resonatorRegistry.get(id);
}

/** Snapshot array of all live resonator runtimes. */
export function getResonators(): ResonatorRuntime[] {
  return [...resonatorRegistry.values()];
}

/**
 * Start (or refresh) a resonator's echo. Emits `resonator:echo-started` on
 * the idle → echoing transition only (refreshes stay silent — the node is
 * already audible/visible). Returns false for unknown ids.
 */
export function startResonatorEcho(id: string, durationS: number): boolean {
  const resonator = resonatorRegistry.get(id);
  if (!resonator) return false;
  const started = startEcho(resonator.echo, durationS);
  if (started) {
    gameEvents.emit('resonator:echo-started', {
      id,
      band: resonator.bands[0],
      durationS,
    });
  }
  return true;
}

/**
 * Cancel an active echo before expiry (Part 2's wrong-order reset). Emits
 * `resonator:echo-cancelled` only when an echo was actually cancelled.
 */
export function cancelResonatorEcho(id: string): boolean {
  const resonator = resonatorRegistry.get(id);
  if (!resonator) return false;
  if (cancelEcho(resonator.echo)) {
    gameEvents.emit('resonator:echo-cancelled', { id });
    return true;
  }
  return false;
}

/**
 * Advance a resonator's echo by `deltaS` (game delta). Returns the tick
 * result so the component can render decay and emit `resonator:echo-expired`
 * on the crossing step — this module stays free of side-effect timing.
 */
export function tickResonatorEcho(id: string, deltaS: number) {
  const resonator = resonatorRegistry.get(id);
  if (!resonator) return { active: false, remaining01: null, expired: false };
  const result = tickEcho(resonator.echo, deltaS);
  if (result.expired) gameEvents.emit('resonator:echo-expired', { id });
  return result;
}
