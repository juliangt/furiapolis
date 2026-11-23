/**
 * core/audio engine — Web Audio wrapper (SPEC 12 §1, issue #4 part 8).
 *
 * Lazy `AudioContext`: created on the first user gesture (pointerdown/keydown
 * once-listeners, autoplay policy). Chrome/Safari may still report the
 * context as `suspended`; `resume()` is retried on every gesture while
 * suspended. If Web Audio is unavailable the whole engine degrades to
 * no-ops — nothing throws.
 *
 * Bus graph: `voices → bus gains (Ambient / Mechanics / UI) → master gain →
 * compressor → destination` (SPEC 12 §1). Game systems never touch Web Audio
 * nodes directly; they play declarative `ToneSpec`s (see `tones.ts`).
 *
 * Pure TypeScript (DOM types only): no three.js / React imports. Volumes are
 * read from `settingsStore` and kept live via its subscription.
 */

import type { AudioBusId } from '../config';
import { AUDIO_BUS_IDS, AUDIO_CONFIG } from '../config';
import type { ToneSpec } from './tones';

/** Minimal gesture-event target contract (tests can pass a bare EventTarget). */
export interface AudioEventTarget {
  addEventListener(type: 'pointerdown' | 'keydown', listener: () => void): void;
  removeEventListener(type: 'pointerdown' | 'keydown', listener: () => void): void;
}

/** Structural subset of AudioContext actually used (mockable in tests). */
interface AudioContextLike {
  currentTime: number;
  sampleRate: number;
  state: 'suspended' | 'running' | 'closed';
  resume(): Promise<void>;
  close(): Promise<void>;
  createOscillator(): OscillatorNodeLike;
  createGain(): GainNodeLike;
  createBiquadFilter(): BiquadFilterNodeLike;
  createDynamicsCompressor(): DynamicsCompressorNodeLike;
  destination: AudioNodeLike;
}

/** An AudioParam can be a connect() destination (LFO → gain modulation). */
interface AudioParamLike {
  value: number;
}

interface AudioNodeLike {
  connect(destination: AudioNodeLike | AudioParamLike): AudioNodeLike | void;
  disconnect(): void;
}

interface OscillatorNodeLike extends AudioNodeLike {
  type: OscillatorType;
  frequency: { value: number; setValueAtTime(value: number, time: number): void; linearRampToValueAtTime(value: number, time: number): void };
  detune: { value: number };
  start(when?: number): void;
  stop(when?: number): void;
}

interface GainNodeLike extends AudioNodeLike {
  gain: {
    value: number;
    setValueAtTime(value: number, time: number): void;
    linearRampToValueAtTime(value: number, time: number): void;
  };
}

interface BiquadFilterNodeLike extends AudioNodeLike {
  type: BiquadFilterType;
  frequency: { value: number };
}

/** Compressor adds no extra surface; kept as an alias for readability. */
type DynamicsCompressorNodeLike = AudioNodeLike;

/** Constructor lookup kept structural so tests can inject a fake. */
type AudioContextCtor = new () => AudioContextLike;

function resolveAudioContextCtor(): AudioContextCtor | null {
  const w = globalThis as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** Internal bus node set for one bus id. */
interface BusNodes {
  input: GainNodeLike;
}

export class AudioEngine {
  private context: AudioContextLike | null = null;
  private buses: Partial<Record<AudioBusId, BusNodes>> = {};
  private master: GainNodeLike | null = null;
  private compressor: DynamicsCompressorNodeLike | null = null;
  private gestureTarget: AudioEventTarget | null = null;
  private gestureListener: (() => void) | null = null;
  private volumes: Record<AudioBusId | 'master', number> = { ...AUDIO_CONFIG.defaultVolumes };

  /** True once the context exists (init on first user gesture). */
  get initialized(): boolean {
    return this.context !== null;
  }

  /** True when Web Audio exists at all (never true in old browsers / jsdom). */
  get supported(): boolean {
    return resolveAudioContextCtor() !== null;
  }

  /** Underlying context state, or 'uninitialized' before the first gesture. */
  get contextState(): 'suspended' | 'running' | 'closed' | 'uninitialized' {
    return this.context?.state ?? 'uninitialized';
  }

  /**
   * Registers gesture listeners that lazily create/resume the context.
   * Idempotent per target. Does NOT create the context synchronously.
   */
  attach(target: AudioEventTarget): void {
    if (this.gestureTarget === target) return;
    this.detachGesture();
    this.gestureListener = () => this.onGesture();
    target.addEventListener('pointerdown', this.gestureListener);
    target.addEventListener('keydown', this.gestureListener);
    this.gestureTarget = target;
  }

  /** Removes gesture listeners. The context (if any) stays alive. */
  detachGesture(): void {
    if (!this.gestureTarget || !this.gestureListener) return;
    this.gestureTarget.removeEventListener('pointerdown', this.gestureListener);
    this.gestureTarget.removeEventListener('keydown', this.gestureListener);
    this.gestureTarget = null;
    this.gestureListener = null;
  }

  /**
   * First gesture: create the context (or resume a suspended one) and apply
   * current volumes. Safe to call any number of times.
   */
  onGesture(): void {
    const Ctor = resolveAudioContextCtor();
    if (!Ctor) return; // Web Audio unavailable: permanent no-op.
    if (!this.context) {
      try {
        this.context = new Ctor();
        this.buildGraph();
        this.applyAllVolumes();
      } catch {
        // Context creation can throw (rare browser edge cases): stay silent.
        this.context = null;
        return;
      }
    }
    if (this.context.state === 'suspended') {
      void this.context.resume().catch(() => {
        /* stays suspended until the next gesture; nothing throws */
      });
    }
  }

  /** Push a volume change (0..1) for any bus or the master. */
  setVolume(bus: AudioBusId | 'master', volume: number): void {
    const { min, max } = AUDIO_CONFIG.volumeClamp;
    const clamped = Math.min(max, Math.max(min, volume));
    this.volumes = { ...this.volumes, [bus]: clamped };
    if (!this.context || !this.master) return;
    const node = bus === 'master' ? this.master : this.buses[bus]?.input;
    if (node) node.gain.value = clamped;
  }

  /** Snapshot of the volumes this engine currently applies. */
  getVolumes(): Record<AudioBusId | 'master', number> {
    return { ...this.volumes };
  }

  /**
   * Render a declarative `ToneSpec` into one-shot voices on `bus`.
   * No-op when the context is missing (pre-gesture / unsupported).
   */
  playTone(spec: ToneSpec, bus: AudioBusId = 'mechanics'): void {
    const ctx = this.context;
    const busInput = this.buses[bus]?.input;
    if (!ctx || !busInput) return;

    const t0 = ctx.currentTime;
    const toneGain = ctx.createGain();
    const v0 = t0;
    const vEnd = t0 + spec.durationS;
    const vAttackEnd = t0 + spec.attackS;
    const vReleaseStart = vEnd - spec.releaseS;
    toneGain.gain.setValueAtTime(0.0001, v0);
    toneGain.gain.linearRampToValueAtTime(spec.gain, vAttackEnd);
    toneGain.gain.setValueAtTime(spec.gain, vReleaseStart);
    toneGain.gain.linearRampToValueAtTime(0.0001, vEnd);

    let tail: AudioNodeLike = toneGain;
    if (spec.filterHz !== undefined) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = Math.max(20, spec.filterHz);
      toneGain.connect(filter);
      tail = filter;
    }
    tail.connect(busInput);

    for (const voice of spec.voices) {
      const osc = ctx.createOscillator();
      osc.type = voice.type;
      osc.frequency.setValueAtTime(voice.freqHz, v0);
      if (voice.glideToHz !== undefined) {
        osc.frequency.linearRampToValueAtTime(voice.glideToHz, vEnd);
      }
      if (voice.detuneCents) osc.detune.value = voice.detuneCents;

      const voiceGain = ctx.createGain();
      voiceGain.gain.value = voice.gain;
      osc.connect(voiceGain);
      voiceGain.connect(toneGain);

      if (voice.amHz !== undefined && voice.amDepth !== undefined && voice.amDepth > 0) {
        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = voice.amHz;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = voice.amDepth * voice.gain;
        lfo.connect(lfoGain);
        lfoGain.connect(voiceGain.gain);
        lfo.start(v0);
        lfo.stop(vEnd);
      }

      osc.start(v0);
      osc.stop(vEnd);
    }
  }

  /** Full teardown (tests, HMR). Detaches gestures and closes the context. */
  dispose(): void {
    this.detachGesture();
    if (this.context && this.context.state !== 'closed') {
      void this.context.close().catch(() => {
        /* already closed races are harmless */
      });
    }
    this.context = null;
    this.buses = {};
    this.master = null;
    this.compressor = null;
  }

  // -- internals ------------------------------------------------------------

  private buildGraph(): void {
    const ctx = this.context;
    if (!ctx) return;
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.connect(this.compressor);
    for (const busId of AUDIO_BUS_IDS) {
      const input = ctx.createGain();
      input.connect(this.master);
      this.buses[busId] = { input };
    }
  }

  private applyAllVolumes(): void {
    if (!this.master) return;
    this.master.gain.value = this.volumes.master;
    for (const busId of Object.keys(this.buses) as AudioBusId[]) {
      const node = this.buses[busId]?.input;
      if (node) node.gain.value = this.volumes[busId];
    }
  }
}

/** Shared engine singleton (one AudioContext per app). */
export const audioEngine = new AudioEngine();
