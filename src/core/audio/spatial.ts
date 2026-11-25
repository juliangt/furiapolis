/**
 * Spatial world emitters (RF-116, SPEC 12 §2 "Emisores en el mundo").
 *
 * Two layers, mirroring the `heartbeat.ts` / `murmur.ts` split:
 *
 * - Pure math (`selectSpatialEmitters`): from the frame's emitter snapshot
 *   plus the listener pose, picks the nearest `audibleCap` ACTIVE emitters
 *   within `rangeM` and computes each one's distance gain (perceptual
 *   `(1 − d/range)^exponent` — the spec's logarithmic loudness fall) and
 *   stereo pan (projection onto the listener's right axis). Writes into a
 *   caller-owned output array — zero per-frame allocations, unit-testable.
 * - `SpatialEmitterMixer`: diffs the desired set against the previous frame
 *   and drives the engine's spatial voices (create / update / release),
 *   so emitters that fall out of the cap (or deactivate) fade out cleanly.
 *
 * The caller (scene layer) feeds registry data in as plain arrays — this
 * module never imports the entity registry, keeping `core/audio` downward
 * closed (dependency invariant: `core/` never imports `entities/`).
 */

import { SPATIAL_EMITTERS_CONFIG, type AudioBusId } from '../config';
import { type SustainedVoiceSpec } from './tones';

// ---------------------------------------------------------------------------
// Frame inputs / outputs (plain data, no three.js types)
// ---------------------------------------------------------------------------

/** Listener pose for one frame (camera position + right axis). */
export interface SpatialListener {
  x: number;
  y: number;
  z: number;
  /** Unit right vector (camera basis X): pan = dot(dirToEmitter, right). */
  rightX: number;
  rightY: number;
  rightZ: number;
}

/** One candidate emitter snapshot (from the frequency node registry). */
export interface SpatialCandidate {
  id: string;
  /** World position. */
  x: number;
  y: number;
  z: number;
  /** Only ACTIVE emitters sound (absorb mechanics can shut them off). */
  active: boolean;
}

/** Per-emitter spatial result written into the mixer's scratch array. */
export interface SpatialEmitterTarget {
  id: string;
  /** 0..1 distance attenuation (already includes the rolloff curve). */
  gain: number;
  /** −1 (hard left) .. 1 (hard right). */
  pan: number;
  /** Distance in m — sort key for the insertion top-K (internal). */
  distanceM: number;
}

// ---------------------------------------------------------------------------
// Pure selection math (unit-tested directly)
// ---------------------------------------------------------------------------

/** Distance attenuation: `(1 − d/range)^exponent`, clamped at 0..1. */
export function distanceGain(distanceM: number, rangeM: number, exponent: number): number {
  if (distanceM >= rangeM) return 0;
  const linear = Math.max(0, 1 - distanceM / rangeM);
  return Math.min(1, Math.pow(linear, exponent));
}

/**
 * Stereo pan from the listener's right axis: the component of the unit
 * direction-to-emitter along `right`. Inaudibly-close emitters sit center.
 */
export function stereoPan(
  offsetX: number,
  offsetY: number,
  offsetZ: number,
  distanceM: number,
  listener: SpatialListener,
): number {
  if (distanceM <= 1e-4) return 0;
  const dot =
    (offsetX * listener.rightX + offsetY * listener.rightY + offsetZ * listener.rightZ) /
    distanceM;
  return Math.min(1, Math.max(-1, dot));
}

/**
 * Selects the nearest (up to `cap`) active candidates within `rangeM` and
 * writes gain/pan results into `out` (mutating its first `count` slots —
 * allocation-free when `out` is reused across frames).
 *
 * Selection is a fixed-size insertion sort over the running top-K: O(n·k)
 * with no per-frame allocations, right for small caps and dozens of nodes.
 * Returns how many slots were written.
 */
export function selectSpatialEmitters(
  candidates: readonly SpatialCandidate[],
  listener: SpatialListener,
  cap: number,
  rangeM: number,
  exponent: number,
  minDistanceM: number,
  out: SpatialEmitterTarget[],
  /** Only the first `limit` candidates are considered (scratch reuse). */
  limit: number = candidates.length,
): number {
  let count = 0;
  const end = Math.min(limit, candidates.length);
  for (let index = 0; index < end; index++) {
    const candidate = candidates[index];
    if (!candidate.active) continue;
    const dx = candidate.x - listener.x;
    const dy = candidate.y - listener.y;
    const dz = candidate.z - listener.z;
    const distanceM = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (distanceM >= rangeM) continue;

    const effectiveDistance = Math.max(distanceM, minDistanceM);
    const gain = distanceGain(effectiveDistance, rangeM, exponent);
    const pan = stereoPan(dx, dy, dz, distanceM, listener);

    // Insertion into the sorted top-K (nearest first); slots carry their
    // distance as the sort key, so comparisons are direct. `out` slots
    // beyond `count` are reused scratch objects, never newly allocated.
    let slot = count;
    if (count === cap) {
      // Farther than the current worst? Skip (sorted ascending by distance,
      // so the last slot is the farthest kept).
      if (distanceM >= out[cap - 1].distanceM) continue;
      slot = cap - 1;
    }
    while (slot > 0 && distanceM < out[slot - 1].distanceM) {
      copyTarget(out[slot - 1], out[slot]);
      slot--;
    }
    const target = out[slot];
    target.id = candidate.id;
    target.gain = gain;
    target.pan = pan;
    target.distanceM = distanceM;
    if (count < cap) count++;
  }
  return count;
}

/** Shift one scratch slot's contents onto the next (insertion sort step). */
function copyTarget(from: SpatialEmitterTarget, to: SpatialEmitterTarget): void {
  to.id = from.id;
  to.gain = from.gain;
  to.pan = from.pan;
  to.distanceM = from.distanceM;
}

// ---------------------------------------------------------------------------
// Mixer (desired-set diff → engine spatial voices)
// ---------------------------------------------------------------------------

/** Structural subset of `SPATIAL_EMITTERS_CONFIG` the mixer consumes. */
export interface SpatialEmittersConfig {
  bus: AudioBusId;
  audibleCap: number;
  rangeM: number;
  rolloffExponent: number;
  minDistanceM: number;
  masterGain: number;
}

/** Engine surface the mixer needs (mockable in tests). */
export interface SpatialVoiceEngine {
  updateSpatialEmitter(id: string, spec: SustainedVoiceSpec | null, gain: number, pan: number): void;
  releaseSpatialEmitter(id: string): void;
  releaseAllSpatialEmitters(): void;
}

/**
 * Frame-rate mixer over the engine's spatial voices. Holds all scratch
 * state (target slots, previous-frame id list, spec cache) so the per-frame
 * `update` performs no allocations.
 */
export class SpatialEmitterMixer {
  private readonly targets: SpatialEmitterTarget[];
  private readonly previousIds: string[] = [];
  private readonly specs = new Map<string, SustainedVoiceSpec>();
  private readonly bus: AudioBusId;
  private readonly cap: number;

  constructor(
    private readonly engine: SpatialVoiceEngine,
    /** Resolves the sustained recipe for one emitter id (cached per id). */
    private readonly specFor: (id: string) => SustainedVoiceSpec,
    config: SpatialEmittersConfig = SPATIAL_EMITTERS_CONFIG,
  ) {
    this.bus = config.bus;
    this.cap = config.audibleCap;
    this.targets = Array.from({ length: config.audibleCap }, () => ({
      id: '',
      gain: 0,
      pan: 0,
      distanceM: 0,
    }));
  }

  /**
   * One frame: select, diff against the previous set, drive the engine.
   * Each target's gain is `distanceGain × masterGain`; band loudness lives
   * in the cached spec.
   */
  update(
    candidates: readonly SpatialCandidate[],
    listener: SpatialListener,
    config: SpatialEmittersConfig = SPATIAL_EMITTERS_CONFIG,
    /** Only the first `count` candidates are considered (scratch reuse). */
    count = candidates.length,
  ): void {
    const written = selectSpatialEmitters(
      candidates,
      listener,
      this.cap,
      config.rangeM,
      config.rolloffExponent,
      config.minDistanceM,
      this.targets,
      count,
    );

    // Diff: release ids that dropped out of the audible set.
    for (const previousId of this.previousIds) {
      let kept = false;
      for (let i = 0; i < written; i++) {
        if (this.targets[i].id === previousId) {
          kept = true;
          break;
        }
      }
      if (!kept) this.engine.releaseSpatialEmitter(previousId);
    }
    this.previousIds.length = 0;
    for (let i = 0; i < written; i++) {
      const target = this.targets[i];
      this.previousIds.push(target.id);
      const spec = this.specs.get(target.id) ?? this.specFor(target.id);
      this.specs.set(target.id, spec);
      this.engine.updateSpatialEmitter(
        target.id,
        spec,
        target.gain * config.masterGain,
        target.pan,
      );
    }
  }

  /** Release everything (pause, teardown). */
  releaseAll(): void {
    this.previousIds.length = 0;
    this.engine.releaseAllSpatialEmitters();
  }

  /** Drop cached specs (tests / HMR). */
  dispose(): void {
    this.releaseAll();
    this.specs.clear();
  }

  /** Bus the mixer plays on (exposed for tests). */
  get busId(): AudioBusId {
    return this.bus;
  }
}
