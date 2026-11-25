import { gameEvents } from '@/core/events';
import type { Band, Vec3 } from '@/core/config';
import type { ReceptorEffect } from '@/core/systems/frequency';

/**
 * FrequencyNode runtime + registry — SPEC 03 (issue #4 part 3).
 *
 * Mutable per-node runtime objects (same pattern as `playerRuntime`) held in
 * a module-level map keyed by id, enumerated by Part 4's targeting system.
 * Registration is static on mount/unmount: allocation-cheap, no per-frame
 * work. Kept out of the component module so fast refresh stays clean.
 *
 * Puzzle systems connect via these getters/setters and the bus events
 * emitted on state changes — no targeting/absorb/inject logic here.
 */

// ---------------------------------------------------------------------------
// Runtime (mutable, frame-cheap — mirrors the playerRuntime pattern)
// ---------------------------------------------------------------------------

/** Mutable per-node state + declarative definition snapshot. */
export interface FrequencyNodeRuntime {
  readonly id: string;
  /** 'emitter' | 'receiver' (maps to the pure system's role). */
  readonly kind: 'emitter' | 'receiver';
  /** Receiver: accepted bands. Emitter: emitted band(s), primary first. */
  readonly bands: readonly Band[];
  /**
   * Receiver: accepts ONLY the special 0 Hz sample (RF-017 / SPEC 03 §1.2 —
   * N3 tractable rail sections). Standard receivers never accept 0 Hz.
   */
  readonly acceptsZeroHz: boolean;
  /**
   * Receiver: accepts SPECIAL out-of-band samples (band `null`, SPEC 03
   * §1.2 — the boss Heart's chaotic frequency, RF-072). Default off.
   */
  readonly acceptsSpecial?: boolean;
  /** Emitter: emitted frequency in Hz (0 for pure receivers). */
  readonly hz: number;
  /** Receiver per-band effect table (SPEC 03 §7 case 6). */
  readonly effects: Partial<Record<Band, ReceptorEffect>>;
  /** Interaction range override in m (undefined = config default). */
  readonly range: number | undefined;
  /** Spawn position (read by targeting for angular-distance scoring). */
  readonly position: Vec3;
  /** Emitters: whether the mechanism is running (SPEC 03 §7 case 1). */
  active: boolean;
  /** Receiver: injection animation in flight (§7 case 2 rejects with 'busy'). */
  busy: boolean;
  /** Receiver: effect currently in progress, if any. */
  currentEffect: ReceptorEffect | null;
}

/**
 * Module map keyed by node id. Static registration on mount/unmount only —
 * enumerate via `getFrequencyNodes()`; never mutate directly.
 */
export const frequencyNodeRegistry = new Map<string, FrequencyNodeRuntime>();

/** Look up a registered node's runtime by id. */
export function getFrequencyNode(id: string): FrequencyNodeRuntime | undefined {
  return frequencyNodeRegistry.get(id);
}

/** Snapshot array of all live node runtimes (targeting candidates). */
export function getFrequencyNodes(): FrequencyNodeRuntime[] {
  return [...frequencyNodeRegistry.values()];
}

/**
 * Toggle an emitter's active flag (SPEC 03 §7 case 1). Mutates the runtime
 * and emits `frequency:emitter-changed` so systems react without coupling.
 * Returns false when `id` is not a live emitter.
 */
export function setEmitterActive(id: string, active: boolean): boolean {
  const node = frequencyNodeRegistry.get(id);
  if (!node || node.kind !== 'emitter') return false;
  node.active = active;
  gameEvents.emit('frequency:emitter-changed', { id, active });
  return true;
}

/**
 * Mark a receiver busy (inject animation in flight) / idle. Emits
 * `frequency:receiver-busy-changed`. Returns false for non-receivers.
 */
export function setReceiverBusy(id: string, busy: boolean): boolean {
  const node = frequencyNodeRegistry.get(id);
  if (!node || node.kind !== 'receiver') return false;
  node.busy = busy;
  gameEvents.emit('frequency:receiver-busy-changed', { id, busy });
  return true;
}

/** Set the receiver's in-progress effect (or clear with null). */
export function setReceiverCurrentEffect(id: string, effect: ReceptorEffect | null): boolean {
  const node = frequencyNodeRegistry.get(id);
  if (!node || node.kind !== 'receiver') return false;
  node.currentEffect = effect;
  return true;
}

/**
 * Reconstruct the pure system's `FrequencyNodeDef` from a runtime so the
 * declarative definition lives in one shape only.
 */
export function toFrequencyNodeDef(node: FrequencyNodeRuntime) {
  return {
    id: node.id,
    role: node.kind === 'emitter' ? ('emisor' as const) : ('receptor' as const),
    bandsAccepted: node.kind === 'receiver' ? node.bands : undefined,
    acceptsZeroHz: node.kind === 'receiver' ? node.acceptsZeroHz : undefined,
    acceptsSpecial: node.kind === 'receiver' ? (node.acceptsSpecial ?? false) : undefined,
    baseHz: node.kind === 'emitter' ? node.hz : undefined,
    effectByBand: node.effects,
    range: node.range,
  };
}
