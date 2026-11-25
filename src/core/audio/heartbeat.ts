/**
 * Heartbeat scheduler — SPEC 05 §1.2 feedback audio (E05 part 3).
 *
 * Drives the synthesized lub-dub: beats are scheduled from a wall-clock
 * reference with drift correction (`nextBeatAt += period`), polled on a short
 * interval so the BPM target can change smoothly (the harmony feedback curve
 * interpolates 60→170 bpm per tier). The "dub" follows its "lub" after a
 * fixed fraction of the beat period (`HEARTBEAT_CONFIG.dubSpacingFraction`);
 * in the last tier (`irregular`) both the spacing and the period jitter so
 * the rhythm reads as arrhythmic.
 *
 * Loudness ("intensity") comes from the harmony feedback snapshot:
 * `heartbeatIntensity(feedback)` maps the vignette curve onto the config's
 * base/max range — faint-but-audible at full Stability (base 60 bpm, SPEC 05
 * §1), rising with instability. At intensity 0 the scheduler stops itself.
 *
 * All actual sound goes through `engine.playTone` on the configured bus, so
 * the existing gesture gating, bus volumes and no-op degradation apply
 * unchanged. `stop()`/`dispose()` mute cleanly (harmony:desynced, detach).
 */

import { HEARTBEAT_CONFIG, type AudioBusId } from '../config';
import { heartbeatDubSpec, heartbeatLubSpec, type ToneSpec } from './tones';
import type { VoicePriority } from './voiceBudget';

/** Subset of the audio engine the scheduler needs (mockable in tests). */
export interface HeartbeatEngine {
  playTone(spec: ToneSpec, bus?: AudioBusId, priority?: VoicePriority): void;
}

/** Beat state the caller keeps updated from the harmony feedback snapshot. */
export interface HeartbeatTarget {
  bpm: number;
  irregular: boolean;
  /** Loudness 0..1 (see `heartbeatIntensity`). 0 stops the scheduler. */
  intensity: number;
}

/**
 * Loudness for a feedback snapshot: the vignette intensity curve doubles as
 * the loudness curve (0 at full Stability → 1 at 0), remapped onto the
 * config's base/max range so the base 60 bpm stays subtly present.
 */
export function heartbeatIntensity(feedback: { vignetteIntensity: number }): number {
  const { baseIntensity, maxIntensity } = HEARTBEAT_CONFIG;
  const t = Math.min(1, Math.max(0, feedback.vignetteIntensity));
  return baseIntensity + (maxIntensity - baseIntensity) * t;
}

/** Random in [min, max) (jitter helper; isolated for test determinism). */
function jitterRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export class HeartbeatScheduler {
  private engine: HeartbeatEngine;
  private timer: ReturnType<typeof setInterval> | null = null;
  private dubTimer: ReturnType<typeof setTimeout> | null = null;
  private nextBeatAtMs = 0;
  private bpm = 60;
  private irregular = false;
  private intensity = 0;

  constructor(engine: HeartbeatEngine) {
    this.engine = engine;
  }

  /**
   * Update the beat target. Starts the scheduler when intensity > 0 and
   * stops it when it hits 0 (full mute without leaving timers behind).
   */
  update(target: HeartbeatTarget): void {
    this.bpm = target.bpm;
    this.irregular = target.irregular;
    this.intensity = Math.min(1, Math.max(0, target.intensity));
    if (this.intensity <= 0) {
      this.stop();
      return;
    }
    if (this.timer === null) {
      this.nextBeatAtMs = Date.now();
      this.timer = setInterval(this.tick, HEARTBEAT_CONFIG.schedulerIntervalMs);
    }
  }

  /** Stop scheduling immediately (desync, detach). Any pending dub is dropped. */
  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.dubTimer !== null) {
      clearTimeout(this.dubTimer);
      this.dubTimer = null;
    }
  }

  /** Alias for `stop()` (lifecycle symmetry with the rest of core/audio). */
  dispose(): void {
    this.stop();
  }

  /**
   * Timer callback — also called directly by tests (deterministic beats
   * without real time).
   */
  tick = (): void => {
    if (this.intensity <= 0) {
      this.stop();
      return;
    }
    const now = Date.now();
    if (now < this.nextBeatAtMs) return;

    const periodMs = (60 / this.bpm) * 1000;
    const periodJitter = this.irregular
      ? jitterRange(
          HEARTBEAT_CONFIG.irregularPeriodJitter.min,
          HEARTBEAT_CONFIG.irregularPeriodJitter.max,
        )
      : 1;
    const spacingMs =
      periodMs * HEARTBEAT_CONFIG.dubSpacingFraction * (this.irregular
        ? jitterRange(
            HEARTBEAT_CONFIG.irregularSpacingJitter.min,
            HEARTBEAT_CONFIG.irregularSpacingJitter.max,
          )
        : 1);

    // "Lub" now, "dub" after the spacing fraction (its own timer so the
    // scheduler interval can stay coarse). Top voice-budget priority
    // (SPEC 12 §6): the Stability beat is never stolen.
    this.engine.playTone(heartbeatLubSpec(this.intensity), HEARTBEAT_CONFIG.bus, 'heartbeat');
    if (this.dubTimer !== null) clearTimeout(this.dubTimer);
    this.dubTimer = setTimeout(() => {
      this.dubTimer = null;
      this.engine.playTone(heartbeatDubSpec(this.intensity), HEARTBEAT_CONFIG.bus, 'heartbeat');
    }, spacingMs);

    // Drift-corrected next beat; never schedule faster than half a period
    // (protects against catching up after long frame stalls).
    this.nextBeatAtMs = Math.max(
      this.nextBeatAtMs + periodMs * periodJitter,
      now + periodMs * 0.5,
    );
  };
}
