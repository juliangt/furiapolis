/**
 * Tango porteño music scheduler (issue #172, SPEC 12 §7) — sits beside
 * `ambience.ts` and layers ON TOP of the stratum ambience (D-16 intact):
 * same bus (`ambient`), same voice-budget tier (`ambience`), same pause and
 * pulse-duck contracts.
 *
 * Two moving parts per preset, both data-driven from `MUSIC_CONFIG`:
 *
 * - SUSTAINED HARMONIC PAD: one sustained voice keyed `music:pad`, faded
 *   with the engine's `updateSpatialEmitter` ramps (crossfade time constant
 *   = `crossfadeS / 3`, ≈95% at exactly `crossfadeS` — the ambience
 *   precedent). Scene changes crossfade the pad; one-shot tracks ring out.
 * - ONE-SHOT LOOP TRACKS (melody / guitar / bass): `buildLoopSchedule()`
 *   expands the preset into (step, ToneSpec) events; the tick loop fires
 *   every event whose next occurrence falls within the look-ahead window,
 *   passing the exact audio-clock delay via `ToneSpec.delayS` — musical
 *   timing from `engine.contextTime`, not wall-clock intervals.
 *
 * PULSE DUCK (RF-114): `duck()` / `cancelDuck()` reuse the ambience duck
 * timings — the pad ramps like an ambience layer AND the tick loop pauses
 * scheduling, so the whole music layer dips under the pulse and breathes
 * back with the stratum.
 *
 * Game-clock respect: `stop()` on pause releases the pad and halts the
 * tick; `resume()` re-fades the pad and re-anchors the loop at the current
 * audio time. `null` preset = silence.
 */

import {
  AMBIENCE_CONFIG,
  AUDIO_MUSIC_DEFAULT_VOLUME,
  MUSIC_CONFIG,
  type MusicPresetId,
  type AudioBusId,
} from '../config';
import {
  advanceLoop,
  buildLoopSchedule,
  buildPadSpec,
  firstOccurrenceS,
  loopSeconds,
  MUSIC_TIMING,
  scheduleDelayS,
  stepSeconds,
} from './musicMath';
import type { SustainedVoiceSpec, ToneSpec } from './tones';
import type { VoicePriority } from './voiceBudget';

/** Duck phases — mirrored from the ambience scheduler's machine. */
export type MusicDuckPhase = 'idle' | 'ducking' | 'silent' | 'restoring';

/** One event's live scheduling state (its next occurrence in audio time). */
interface ScheduledEvent {
  step: number;
  spec: ToneSpec;
  nextTimeS: number;
}

/** Subset of the audio engine the scheduler needs (mockable in tests). */
export interface MusicEngine {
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
  /** Audio-clock seconds (Web Audio `currentTime`, 0 pre-gesture). */
  readonly contextTime: number;
}

/** Engine voice key of the sustained pad. */
const PAD_VOICE_ID = 'music:pad';

export class MusicScheduler {
  private engine: MusicEngine;
  private timer: ReturnType<typeof setInterval> | null = null;
  private events: ScheduledEvent[] = [];
  private currentPreset: MusicPresetId | null = null;
  private paused = false;
  /**
   * Per-layer music volume from settings (issue #181), 0..1. 0 = music OFF:
   * no pad voice, no note scheduling — regardless of the preset in play.
   * Loudness multiplies every pad fade and scheduled note gain on top of
   * the ambient bus volume, which still applies once enabled.
   */
  private volume = AUDIO_MUSIC_DEFAULT_VOLUME;
  /** Pending fade-out release of the outgoing pad (crossfade tail). */
  private releaseTimer: ReturnType<typeof setTimeout> | null = null;

  private duckPhase: MusicDuckPhase = 'idle';
  private duckTimers: Array<ReturnType<typeof setTimeout>> = [];

  constructor(engine: MusicEngine) {
    this.engine = engine;
  }

  /** Preset currently faded in (diagnostics / tests). */
  get preset(): MusicPresetId | null {
    return this.currentPreset;
  }

  /** Current pulse-duck phase (diagnostics / tests). */
  get phase(): MusicDuckPhase {
    return this.duckPhase;
  }

  /** Whether the tick loop is halted by pause (diagnostics / tests). */
  get isPaused(): boolean {
    return this.paused;
  }

  /** Current music volume (diagnostics / tests). */
  get volumeLevel(): number {
    return this.volume;
  }

  /**
   * Apply the settings music volume (issue #181). Going to 0 silences the
   * layer (pad ramps down, tick loop stops scheduling) while the preset
   * stays registered — raising it back above 0 re-anchors the loop and
   * fades the pad in, so no stale note burst plays on re-enable. Clamped
   * 0..1; idempotent for the same value.
   */
  setVolume(volume: number): void {
    const clamped = Math.min(1, Math.max(0, volume));
    if (clamped === this.volume) return;
    const wasAudible = this.volume > 0;
    this.volume = clamped;
    if (wasAudible && clamped <= 0) {
      // Music OFF: ramp the pad to silence (padSpec unchanged so re-enabling
      // can rebuild from it). While paused the pad is already released.
      if (this.padSpec !== null && !this.paused) {
        this.engine.updateSpatialEmitter(PAD_VOICE_ID, this.padSpec, 0, 0, {
          bus: MUSIC_CONFIG.bus,
          smoothingS: MUSIC_CONFIG.crossfadeS / 3,
        });
      }
    } else if (!wasAudible && clamped > 0 && this.currentPreset !== null && !this.paused) {
      // Music ON: re-run setPreset so the pad fades to gain×volume and the
      // loop re-anchors at the current audio time (no catch-up note burst).
      const preset = this.currentPreset;
      this.currentPreset = null;
      this.setPreset(preset);
    } else if (wasAudible && clamped > 0 && this.padSpec !== null &&
      this.currentPreset !== null && !this.paused) {
      // Volume change while audible: re-ramp the pad to gain × new volume.
      const gain = (MUSIC_CONFIG.presets[this.currentPreset].pad?.gain ?? 0) * clamped;
      this.engine.updateSpatialEmitter(PAD_VOICE_ID, this.padSpec, gain, 0, {
        bus: MUSIC_CONFIG.bus,
        smoothingS: MUSIC_CONFIG.crossfadeS / 3,
      });
    }
  }

  /**
   * Crossfade to a preset (or to silence with `null`). Idempotent for the
   * same preset. The pad fades like an ambience layer; one-shot tracks stop
   * being scheduled immediately and simply ring out.
   */
  setPreset(preset: MusicPresetId | null): void {
    if (preset === this.currentPreset) return;
    // A preset change mid-duck restores first so duck timers never touch
    // the new pad.
    this.cancelDuck();
    const crossfadeS = MUSIC_CONFIG.crossfadeS;
    const fade = crossfadeS / 3;

    // Outgoing pad: ramp to 0, hard-release after the fade tail. While
    // paused the pad was already released — skip the engine call.
    if (this.releaseTimer !== null) {
      clearTimeout(this.releaseTimer);
      this.releaseTimer = null;
    }
    if (!this.paused) {
      const outgoing = this.padSpec;
      if (outgoing !== null) {
        this.engine.updateSpatialEmitter(PAD_VOICE_ID, outgoing, 0, 0, {
          bus: MUSIC_CONFIG.bus,
          smoothingS: fade,
        });
        this.releaseTimer = setTimeout(() => {
          this.releaseTimer = null;
          this.engine.releaseSpatialEmitter(PAD_VOICE_ID);
        }, crossfadeS * 1000);
      }
    }

    this.currentPreset = preset;
    this.rescheduleLoop(preset);

    // Incoming pad: fade in from silence (built at gain 0 by the engine on
    // first update). While paused it is NOT built — resume() re-runs this.
    if (preset !== null && !this.paused && this.volume > 0) {
      const def = MUSIC_CONFIG.presets[preset];
      this.padSpec = buildPadSpec(def);
      this.engine.updateSpatialEmitter(PAD_VOICE_ID, this.padSpec, (def.pad?.gain ?? 0) * this.volume, 0, {
        bus: MUSIC_CONFIG.bus,
        smoothingS: fade,
        priority: MUSIC_CONFIG.priority,
      });
    }
  }

  /**
   * Pulse duck (RF-114, issue #172): the music dips with the ambience — pad
   * ramps to 0 over the ambience `rampInS`, the tick loop suspends (no new
   * notes), then the pad ramps back over `rampOutS` and scheduling resumes.
   * No-op while paused, without a preset, or if a duck is already in flight.
   */
  duck(): void {
    if (this.paused || this.currentPreset === null || this.volume <= 0 || this.duckPhase !== 'idle') return;
    const { rampInS, silenceS } = AMBIENCE_CONFIG.pulseDuck;
    if (this.padSpec !== null) {
      this.engine.updateSpatialEmitter(PAD_VOICE_ID, this.padSpec, 0, 0, {
        bus: MUSIC_CONFIG.bus,
        smoothingS: rampInS,
      });
    }
    this.duckPhase = 'ducking';
    this.duckTimers.push(
      setTimeout(() => {
        this.duckPhase = 'silent';
      }, rampInS * 1000),
    );
    this.duckTimers.push(setTimeout(() => this.restoreFromDuck(), (rampInS + silenceS) * 1000));
  }

  /** Cancel an in-flight duck and restore immediately. No-op when idle. */
  cancelDuck(): void {
    if (this.duckPhase === 'idle') return;
    this.restoreFromDuck();
  }

  /** Issue the ramp-back to the pad gain and clear the duck state. */
  private restoreFromDuck(): void {
    for (const timer of this.duckTimers) clearTimeout(timer);
    this.duckTimers = [];
    this.duckPhase = 'restoring';
    const { rampOutS } = AMBIENCE_CONFIG.pulseDuck;
    const preset = this.currentPreset;
    if (this.padSpec !== null && preset !== null && !this.paused) {
      const gain = (MUSIC_CONFIG.presets[preset].pad?.gain ?? 0) * this.volume;
      this.engine.updateSpatialEmitter(PAD_VOICE_ID, this.padSpec, gain, 0, {
        bus: MUSIC_CONFIG.bus,
        smoothingS: rampOutS,
      });
    }
    this.duckPhase = 'idle';
  }

  /**
   * Pause: stop the tick loop, drop any duck and release the pad (same
   * contract as the ambience scheduler — the engine's shared pool may be
   * flushed by `releaseAllSpatialEmitters` from the ambience stop anyway,
   * but the scheduler releases its own voice to stay self-contained).
   */
  stop(): void {
    this.paused = true;
    for (const timer of this.duckTimers) clearTimeout(timer);
    this.duckTimers = [];
    this.duckPhase = 'idle';
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.releaseTimer !== null) {
      clearTimeout(this.releaseTimer);
      this.releaseTimer = null;
    }
    this.engine.releaseSpatialEmitter(PAD_VOICE_ID);
  }

  /**
   * Resume after a pause: re-fade the current preset's pad and re-anchor
   * the loop at the current audio time. No-op while not paused or without
   * a preset.
   */
  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    const preset = this.currentPreset;
    this.currentPreset = null;
    this.setPreset(preset);
  }

  /** Stop everything permanently (detach / dispose). */
  dispose(): void {
    this.stop();
    this.currentPreset = null;
    this.padSpec = null;
    this.events = [];
  }

  /**
   * Tick callback (also called directly by tests for determinism): fires
   * every event whose next occurrence is within the look-ahead window,
   * passing the exact audio-clock delay. Suspended while paused or mid-duck
   * (the music dips under the pulse, RF-114).
   */
  tick = (): void => {
    if (this.paused || this.currentPreset === null || this.volume <= 0 || this.duckPhase !== 'idle') return;
    const preset = MUSIC_CONFIG.presets[this.currentPreset];
    const loopS = loopSeconds(preset);
    const now = this.engine.contextTime;
    for (const event of this.events) {
      while (event.nextTimeS <= now + MUSIC_TIMING.lookaheadS) {
        const spec: ToneSpec = {
          ...event.spec,
          // Per-layer music volume (issue #181) multiplies the note gain;
          // master + ambient bus volumes still apply in the engine.
          gain: event.spec.gain * this.volume,
          delayS: scheduleDelayS(event.nextTimeS, now, MUSIC_TIMING.maxScheduleAheadS),
        };
        this.engine.playTone(spec, MUSIC_CONFIG.bus, MUSIC_CONFIG.priority);
        event.nextTimeS = advanceLoop(event.nextTimeS, loopS);
      }
    }
  };

  // -- internals ------------------------------------------------------------

  /** Pad spec of the currently faded-in preset (null = none / silent). */
  private padSpec: SustainedVoiceSpec | null = null;

  /** Rebuild the loop schedule anchored at the CURRENT audio time. */
  private rescheduleLoop(preset: MusicPresetId | null): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.events = [];
    if (preset === null || this.paused || this.volume <= 0) return;
    const def = MUSIC_CONFIG.presets[preset];
    const stepS = stepSeconds(def.tempoBpm);
    const anchor = this.engine.contextTime;
    for (const event of buildLoopSchedule(def)) {
      this.events.push({
        step: event.step,
        spec: event.spec,
        nextTimeS: firstOccurrenceS(anchor, event.step, stepS),
      });
    }
    this.timer = setInterval(this.tick, MUSIC_CONFIG.schedulerIntervalMs);
  }
}
