/**
 * Voice murmur scheduler — SPEC 10 §1.1 (rule D-12, issue #41 part 4).
 *
 * Characters "speak" without recorded voices: while a dialogue line is on
 * screen, a short synthetic murmur runs underneath it, one timbre per
 * diegetic channel (grave grumble for Vance, warm murmur for Clara, nasal
 * lab speaker for Varga — see `VOICE_MURMUR_CONFIG.channels`).
 *
 * Structure mirrors `heartbeat.ts`: the pure layer here builds a
 * deterministic syllable plan (`murmurPlan` — no Web Audio, unit-testable);
 * the `MurmurScheduler` renders the plan through `engine.playTone` on the
 * configured bus, so gesture gating, bus volumes and no-op degradation
 * apply unchanged. `stop()` mutes cleanly (beat completed / skipped /
 * replaced) without leaving timers behind.
 *
 * Prosody is loosely synced to the line: the syllable count grows with the
 * text length and the murmur spans a fixed fraction of the line's display
 * duration (the RF-093 `subtitleLineDurationMs` value). The pitch contour
 * is seeded from the beat id, so the same line always "speaks" the same
 * way — deterministic-ish prosody, no recorded intonation needed.
 */

import { VOICE_MURMUR_CONFIG, type AudioBusId } from '../config';
import { type ToneSpec, type ToneVoice } from './tones';
import type { VoicePriority } from './voiceBudget';

/** Diegetic dialogue channel id (mirrors `StoryChannel`, structural). */
export type MurmurChannel = 'clara-tube' | 'vance-screen' | 'varga-speaker';

/** Subset of the audio engine the scheduler needs (mockable in tests). */
export interface MurmurEngine {
  playTone(spec: ToneSpec, bus?: AudioBusId, priority?: VoicePriority): void;
}

/** One planned syllable: an offset from line start plus its tone spec. */
export interface MurmurSyllable {
  /** Offset from the line's start in ms (when the syllable plays). */
  offsetMs: number;
  spec: ToneSpec;
}

/** Inputs for one line's murmur plan. */
export interface MurmurPlanInput {
  channel: MurmurChannel;
  /** Seed for the deterministic contour (the beat id, typically). */
  seed: string;
  /** Resolved line text (length drives the syllable count). */
  text: string;
  /** The line's total display time in ms (RF-093 rule value). */
  durationMs: number;
}

// ---------------------------------------------------------------------------
// Deterministic helpers (pure; isolated for tests)
// ---------------------------------------------------------------------------

/** FNV-1a string hash → uint32 seed (stable across sessions). */
export function hashSeed(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** mulberry32 PRNG: deterministic uint32 seed → float in [0, 1). */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds one line's murmur plan. Pure: same inputs → same syllables.
 *
 * The syllable count grows with the text length (`charsPerSyllable`,
 * clamped to `minCount`/`maxCount`); syllables are spread evenly across
 * `spanFraction` of the line's display time. Each syllable's pitch walks a
 * seeded random contour around the channel's `baseHz` (±`contourFraction`),
 * and its duration jitters inside `durationS` — speech-like, without being
 * an impression.
 */
export function murmurPlan(input: MurmurPlanInput): MurmurSyllable[] {
  const { syllable, channels } = VOICE_MURMUR_CONFIG;
  const def = channels[input.channel];
  const chars = [...input.text.trim()].length;
  if (chars === 0 || input.durationMs <= 0) return [];
  const rawCount = chars / syllable.charsPerSyllable;
  const count = Math.round(
    Math.min(syllable.maxCount, Math.max(syllable.minCount, rawCount)),
  );
  if (count <= 0 || input.durationMs <= 0) return [];

  const random = mulberry32(hashSeed(input.seed));
  const spanMs = input.durationMs * syllable.spanFraction;
  const stepMs = spanMs / count;

  const syllables: MurmurSyllable[] = [];
  for (let i = 0; i < count; i++) {
    const durationS =
      syllable.durationS.min +
      random() * (syllable.durationS.max - syllable.durationS.min);
    // Pitch contour: seeded walk around the base, plus a gentle rise toward
    // the end of the line (a questioning cadence reads well under text).
    const contour = (random() * 2 - 1) * def.contourFraction;
    const cadence = ((i + 1) / count - 0.5) * def.contourFraction;
    const freqHz = def.baseHz * (1 + contour + cadence);
    const voices: ToneVoice[] = [
      { type: def.type, freqHz, gain: 1 },
    ];
    if (def.harmonicRatio > 0 && def.harmonicGain > 0) {
      voices.push({ type: 'sine', freqHz: freqHz * def.harmonicRatio, gain: def.harmonicGain });
    }
    syllables.push({
      offsetMs: Math.round(i * stepMs),
      spec: {
        voices,
        durationS,
        attackS: 0.015,
        releaseS: Math.max(0.02, durationS - 0.015),
        filterHz: def.filterHz,
        gain: def.gain,
      },
    });
  }
  return syllables;
}

// ---------------------------------------------------------------------------
// Scheduler (renders the plan through the engine, cancellable)
// ---------------------------------------------------------------------------

export class MurmurScheduler {
  private engine: MurmurEngine;
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor(engine: MurmurEngine) {
    this.engine = engine;
  }

  /**
   * Speak one line: cancels any murmur in flight and schedules the plan's
   * syllables on the configured bus. No-op when the plan is empty.
   */
  start(input: MurmurPlanInput): void {
    this.stop();
    const bus = VOICE_MURMUR_CONFIG.bus;
    for (const syllable of murmurPlan(input)) {
      this.timers.push(
        setTimeout(() => {
          this.engine.playTone(syllable.spec, bus, 'murmur');
        }, syllable.offsetMs),
      );
    }
  }

  /** Stop the murmur immediately (line done, beat skipped, detach). */
  stop(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers = [];
  }

  /** Alias for `stop()` (lifecycle symmetry with the rest of core/audio). */
  dispose(): void {
    this.stop();
  }
}
