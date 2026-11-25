/**
 * Stratum ambience scheduler — SPEC 12 §3 (D-16, E18 task 2, issue #19).
 *
 * Two moving parts per preset, both data-driven from
 * `AMBIENCE_CONFIG` (core/config/audio.config.ts):
 *
 * - CONTINUOUS DRONE LAYERS: sustained voices on the ambient bus (same node
 *   family as the spatial emitters, no pan), keyed `ambience:<layerId>`.
 * - PROCEDURAL TIMED EVENTS: one-shot specs re-fired at random intervals in
 *   `[minIntervalS, maxIntervalS)` (wall-clock with random arming, same
 *   pattern as the heartbeat scheduler).
 *
 * STRATUM CHANGE = crossfade: outgoing layers ramp their gain to 0 with a
 * `setTargetAtTime` time constant of `crossfadeS / 3` (≈95% at exactly
 * `crossfadeS` — exponential approach, no discontinuities, so click-free)
 * and are hard-released after the fade tail; incoming layers fade in from
 * silence over the same constant. The engine's shared `updateSpatialEmitter`
 * performs the ramps (same spec object → no node rebuild), so no Web Audio
 * nodes are touched here.
 *
 * PULSE DUCK (SPEC 12 §3, RF-114, E18 task 4): the Resonance Pulse silences
 * the ambience 0.5 s ("suction") before its low hit. `duck()` ramps every
 * current layer to 0 over `AMBIENCE_CONFIG.pulseDuck.rampInS`, holds silence
 * for `silenceS` and ramps the gains back over `rampOutS` (the hit lands at
 * the end of the silence — see hooks.ts, which drives this from the pulse
 * charge store edge). `cancelDuck()` restores immediately (early charge
 * release). The duck respects pause: `stop()` drops it and `resume()`
 * re-fades the stratum normally.
 *
 * Game-clock respect: `stop()` on `game:phase-changed → paused` clears the
 * event timer and releases every ambience voice (heartbeat precedent);
 * `resume()` re-fades the current stratum in. `null` stratum = silent.
 */

import {
  AMBIENCE_CONFIG,
  type AmbienceStratumId,
  type AudioBusId,
} from '../config';
import { sustainedAmbienceLayerSpec, type SustainedVoiceSpec, type ToneSpec } from './tones';
import type { VoicePriority } from './voiceBudget';

/**
 * One event def as literally configured (`as const` — readonly shapes).
 * Derived from the config table instead of re-declared, so the scheduler
 * always matches the data.
 */
type AmbienceEvent = (typeof AMBIENCE_CONFIG)[AmbienceStratumId]['events'][number];

/** Subset of the audio engine the scheduler needs (mockable in tests). */
export interface AmbienceEngine {
  updateSpatialEmitter(
    id: string,
    spec: SustainedVoiceSpec | null,
    gain: number,
    pan: number,
    options?: { bus?: AudioBusId; smoothingS?: number; priority?: VoicePriority },
  ): void;
  releaseSpatialEmitter(id: string): void;
  releaseAllSpatialEmitters(): void;
  playTone(spec: ToneSpec, bus?: AudioBusId, priority?: VoicePriority): void;
}

/** Voice key for one drone layer (namespaced so spatial ids never collide). */
function layerVoiceId(layerId: string): string {
  return `ambience:${layerId}`;
}

/** Random in [min, max) (isolated for test determinism). */
function jitterRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** One active event's scheduling state (fixed-size rebuild per stratum). */
interface EventState {
  def: AmbienceEvent;
  /** Wall-clock ms timestamp of the next occurrence. */
  nextAtMs: number;
}

/**
 * Pulse-duck state machine (SPEC 12 §3): idle → ducking (ramping to 0) →
 * silent (the 0.5 s before the hit) → idle (restore ramp issued). `restoring`
 * marks an early cancel issuing the ramp-back — kept distinct so tests (and
 * the dev probe) can observe it.
 */
export type DuckPhase = 'idle' | 'ducking' | 'silent' | 'restoring';

export class AmbienceScheduler {
  private engine: AmbienceEngine;
  private timer: ReturnType<typeof setInterval> | null = null;
  private events: EventState[] = [];
  /** Specs of the layers currently faded in (fade-out reuses the object). */
  private layerSpecs = new Map<string, SustainedVoiceSpec>();
  private currentStratum: AmbienceStratumId | null = null;
  private paused = false;
  /** Pending fade-out releases (layer id → timeout handle). */
  private releaseTimers = new Map<string, ReturnType<typeof setTimeout>>();

  /** Pulse-duck state machine phase (SPEC 12 §3 suction, see duck()). */
  private duckPhase: DuckPhase = 'idle';
  /** Pending duck timers (silence marker + restore). */
  private duckTimers: Array<ReturnType<typeof setTimeout>> = [];

  constructor(engine: AmbienceEngine) {
    this.engine = engine;
  }

  /** Stratum currently faded in (diagnostics / tests). */
  get stratum(): AmbienceStratumId | null {
    return this.currentStratum;
  }

  /** Current pulse-duck phase (diagnostics / tests / dev probe). */
  get phase(): DuckPhase {
    return this.duckPhase;
  }

  /**
   * Crossfade to a stratum (or to silence with `null`). Idempotent for the
   * same stratum (level changes within one stratum — N1→N2 — are no-ops,
   * which is exactly the SPEC 12 §3 contract: the stratum defines the
   * soundscape, not the level).
   */
  setStratum(stratum: AmbienceStratumId | null): void {
    if (stratum === this.currentStratum) return;
    // A stratum change mid-duck is a level change during the 0.6 s charge —
    // restore first so the duck timers never touch the new stratum's layers.
    this.cancelDuck();
    const crossfadeMs = AMBIENCE_CONFIG.crossfadeS * 1000;
    const fade = AMBIENCE_CONFIG.crossfadeS / 3;

    // Outgoing layers: ramp to 0 at crossfade speed (the SAME spec object,
    // so the engine keeps the already-playing nodes), hard-release later.
    // While paused the voices were already released — skip the engine calls
    // entirely (they would create silent placeholder voices).
    for (const [id, spec] of this.layerSpecs) {
      if (!this.paused) {
        this.engine.updateSpatialEmitter(id, spec, 0, 0, {
          bus: AMBIENCE_CONFIG.bus,
          smoothingS: fade,
        });
      }
      const pending = this.releaseTimers.get(id);
      if (pending !== undefined) clearTimeout(pending);
      this.releaseTimers.set(
        id,
        setTimeout(() => {
          this.releaseTimers.delete(id);
          this.engine.releaseSpatialEmitter(id);
        }, crossfadeMs),
      );
    }
    this.layerSpecs.clear();

    this.currentStratum = stratum;
    this.rescheduleEvents(stratum);

    // Incoming layers: fade in from silence (engine creates them at gain 0).
    // While paused the voices are NOT built — `resume()` re-runs this path
    // (the audit fix: a stratum change mid-pause must not sound).
    if (stratum !== null && !this.paused) {
      const preset = AMBIENCE_CONFIG[stratum];
      for (const layer of preset.layers) {
        const spec = sustainedAmbienceLayerSpec(layer);
        this.layerSpecs.set(layerVoiceId(layer.id), spec);
        this.engine.updateSpatialEmitter(layerVoiceId(layer.id), spec, layer.gain, 0, {
          bus: AMBIENCE_CONFIG.bus,
          smoothingS: fade,
          priority: 'ambience',
        });
      }
    }
  }

  /**
   * Pulse duck (SPEC 12 §3, RF-114): suck the ambience to zero, hold
   * `pulseDuck.silenceS` of full silence ending on the pulse hit, then ramp
   * the stratum gains back over `pulseDuck.rampOutS`. No-op while paused,
   * without a stratum, or if a duck is already in flight (a second charge
   * can't start while the first is active — recharge gate).
   */
  duck(): void {
    if (this.paused || this.currentStratum === null || this.duckPhase !== 'idle') return;
    const { rampInS, silenceS } = AMBIENCE_CONFIG.pulseDuck;
    for (const [id, spec] of this.layerSpecs) {
      this.engine.updateSpatialEmitter(id, spec, 0, 0, {
        bus: AMBIENCE_CONFIG.bus,
        smoothingS: rampInS,
      });
    }
    this.duckPhase = 'ducking';
    this.duckTimers.push(
      setTimeout(() => {
        this.duckPhase = 'silent';
      }, rampInS * 1000),
    );
    // The caller times `duck()` so this restore lands right after the hit.
    this.duckTimers.push(setTimeout(() => this.restoreFromDuck(), (rampInS + silenceS) * 1000));
  }

  /**
   * Cancel an in-flight duck and restore the stratum gains immediately
   * (pulse charge released before the hit, stratum change, pause).
   * No-op when idle.
   */
  cancelDuck(): void {
    if (this.duckPhase === 'idle') return;
    this.restoreFromDuck();
  }

  /** Issue the ramp-back to the stratum gains and clear the duck state. */
  private restoreFromDuck(): void {
    for (const timer of this.duckTimers) clearTimeout(timer);
    this.duckTimers = [];
    if (this.duckPhase === 'restoring') return;
    this.duckPhase = 'restoring';
    const { rampOutS } = AMBIENCE_CONFIG.pulseDuck;
    // Read layerSpecs at fire time: a stratum change re-fades from scratch,
    // so the restore always targets the CURRENT layers' configured gains.
    for (const [id, spec] of this.layerSpecs) {
      const layer = this.currentLayerGain(id);
      this.engine.updateSpatialEmitter(id, spec, layer, 0, {
        bus: AMBIENCE_CONFIG.bus,
        smoothingS: rampOutS,
      });
    }
    this.duckPhase = 'idle';
  }

  /** Configured gain of a currently faded-in layer (0 if unknown). */
  private currentLayerGain(id: string): number {
    const stratum = this.currentStratum;
    if (stratum === null) return 0;
    const layerId = id.slice('ambience:'.length);
    return AMBIENCE_CONFIG[stratum].layers.find((l) => l.id === layerId)?.gain ?? 0;
  }

  /**
   * Pause: clear the event timer, cancel pending releases and release every
   * ambience voice immediately (same contract as the spatial mixer).
   */
  stop(): void {
    this.paused = true;
    // Drop any in-flight duck WITHOUT ramps: every voice is released right
    // below, and `resume()` re-fades the stratum from scratch anyway.
    for (const timer of this.duckTimers) clearTimeout(timer);
    this.duckTimers = [];
    this.duckPhase = 'idle';
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    for (const timer of this.releaseTimers.values()) clearTimeout(timer);
    this.releaseTimers.clear();
    // Release ALL voices: covers layers mid-fade-out too (their ids are not
    // in layerSpecs anymore). The shared engine pool is fine to flush — the
    // spatial mixer does the same on pause.
    this.engine.releaseAllSpatialEmitters();
  }

  /**
   * Resume after a pause (or first start): re-fade the current stratum in
   * and restart the event timer. No-op while not paused or without a
   * stratum.
   */
  resume(): void {
    if (!this.paused || this.currentStratum === null) return;
    this.paused = false;
    const stratum = this.currentStratum;
    // Voices were released on pause: re-run the fade-in path from scratch.
    this.currentStratum = null;
    this.setStratum(stratum);
  }

  /** Stop everything permanently (detach / dispose). */
  dispose(): void {
    this.stop();
    this.currentStratum = null;
    this.events = [];
    this.layerSpecs.clear();
  }

  /**
   * Timer callback — also called directly by tests (deterministic without
   * real time). Fires due events (gain-jittered) and re-arms their intervals.
   */
  tick = (): void => {
    if (this.paused) return;
    const now = Date.now();
    for (const event of this.events) {
      if (now < event.nextAtMs) continue;
      const gainJitter = 'gainJitter' in event.def ? event.def.gainJitter : undefined;
      const factor =
        gainJitter === undefined ? 1 : jitterRange(gainJitter.min, gainJitter.max);
      if (factor > 0) {
        this.engine.playTone(event.def.spec, AMBIENCE_CONFIG.bus, 'ambience');
      }
      event.nextAtMs =
        now + jitterRange(event.def.minIntervalS, event.def.maxIntervalS) * 1000;
    }
  };

  // -- internals ------------------------------------------------------------

  /**
   * Rebuild the event list for a stratum: first occurrence at a random
   * offset inside the interval (no machine-gun on entry), then start the
   * poll timer if there is anything to schedule.
   */
  private rescheduleEvents(stratum: AmbienceStratumId | null): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.events = [];
    if (stratum === null || this.paused) return;
    const preset = AMBIENCE_CONFIG[stratum];
    const now = Date.now();
    for (const def of preset.events) {
      this.events.push({
        def,
        nextAtMs: now + jitterRange(def.minIntervalS, def.maxIntervalS) * 1000,
      });
    }
    this.timer = setInterval(this.tick, AMBIENCE_CONFIG.schedulerIntervalMs);
  }
}
