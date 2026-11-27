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
import { AUDIO_BUS_IDS, AUDIO_CONFIG, SPATIAL_EMITTERS_CONFIG } from '../config';
import type { SustainedVoiceSpec, ToneSpec } from './tones';
import { VoiceBudget, type VoicePriority } from './voiceBudget';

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
  createStereoPanner?(): StereoPannerNodeLike;
  createBuffer(channels: number, length: number, sampleRate: number): AudioBufferLike;
  createBufferSource(): AudioBufferSourceNodeLike;
  destination: AudioNodeLike;
}

/** AudioBuffer surface actually used (noise generation for ambience). */
interface AudioBufferLike {
  getChannelData(channel: number): Float32Array;
}

/** Looping buffer source (`type: 'noise'` voices, ambience textures). */
interface AudioBufferSourceNodeLike extends AudioNodeLike {
  buffer: AudioBufferLike | null;
  loop: boolean;
  start(when?: number): void;
  stop(when?: number): void;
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
    setTargetAtTime(value: number, time: number, timeConstant: number): void;
  };
}

/** Stereo panner (spatial emitters); optional — Safari always has it, but
 * the engine degrades to plain gain chains when a runtime lacks it. */
interface StereoPannerNodeLike extends AudioNodeLike {
  pan: {
    value: number;
    setTargetAtTime(value: number, time: number, timeConstant: number): void;
  };
}

/** Stoppable handle for sustained spatial-voice oscillators. */
interface StoppableNode {
  stop(when?: number): void;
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

/** Live sustained spatial voice for one world emitter (RF-116). */
interface SpatialVoiceNodes {
  spec: SustainedVoiceSpec;
  /** Distance-attenuation gain (the per-frame updated node). */
  gain: GainNodeLike;
  panner: StereoPannerNodeLike | null;
  oscillators: StoppableNode[];
  /** Voice-budget allocation backing this voice (freed on release). */
  allocationId: number;
}

/** One in-flight one-shot registered against the voice budget. */
interface OneShotEntry {
  /** Every started node (eviction stops them early). */
  nodes: StoppableNode[];
  /** Natural-end cleanup timer (frees the budget allocation). */
  cleanupTimer: ReturnType<typeof setTimeout>;
}

export class AudioEngine {
  private context: AudioContextLike | null = null;
  private buses: Partial<Record<AudioBusId, BusNodes>> = {};
  private master: GainNodeLike | null = null;
  private compressor: DynamicsCompressorNodeLike | null = null;
  private gestureTarget: AudioEventTarget | null = null;
  private gestureListener: (() => void) | null = null;
  private volumes: Record<AudioBusId | 'master', number> = { ...AUDIO_CONFIG.defaultVolumes };
  /** Sustained spatial emitter voices, keyed by emitter node id (RF-116). */
  private spatialVoices = new Map<string, SpatialVoiceNodes>();
  /** Per-context cached brown-noise buffer (ambience textures, SPEC 12 §3). */
  private cachedNoiseBuffer: AudioBufferLike | null = null;
  /** 24-voice cap + eviction policy (SPEC 12 §6, E18 task 5). */
  private readonly budget = new VoiceBudget(AUDIO_CONFIG.voiceBudget.maxVoices);
  /** In-flight one-shots keyed by budget allocation id (eviction + cleanup). */
  private oneShots = new Map<number, OneShotEntry>();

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
   * Audio-clock time in s (`context.currentTime`), or 0 pre-gesture. The
   * music scheduler (issue #172) uses it to schedule notes with musical
   * timing (`ToneSpec.delayS`), not wall-clock intervals.
   */
  get contextTime(): number {
    return this.context?.currentTime ?? 0;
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

  /**
   * Push a volume change (0..1) for any bus or the master. Applied with
   * `setTargetAtTime` (RF-113, E18 task 5): exponential approach, no sample
   * discontinuity — slider drags stay click-free.
   */
  setVolume(bus: AudioBusId | 'master', volume: number): void {
    const { min, max } = AUDIO_CONFIG.volumeClamp;
    const clamped = Math.min(max, Math.max(min, volume));
    this.volumes = { ...this.volumes, [bus]: clamped };
    const ctx = this.context;
    if (!ctx || !this.master) return;
    const node = bus === 'master' ? this.master : this.buses[bus]?.input;
    if (node) node.gain.setTargetAtTime(clamped, ctx.currentTime, AUDIO_CONFIG.volumeSmoothingS);
  }

  /** Snapshot of the volumes this engine currently applies. */
  getVolumes(): Record<AudioBusId | 'master', number> {
    return { ...this.volumes };
  }

  /** Voice-budget usage (diagnostics / tests / dev probe). */
  get voiceBudgetUsage(): { used: number; capacity: number } {
    return { used: this.budget.used, capacity: this.budget.capacity };
  }

  /**
   * Render a declarative `ToneSpec` into one-shot voices on `bus`.
   * No-op when the context is missing (pre-gesture / unsupported) and when
   * the voice budget refuses the allocation (SPEC 12 §6 cap: a request that
   * cannot fit even after evicting strictly-lower-priority voices is
   * dropped — `priority` drives who gets stolen).
   */
  playTone(spec: ToneSpec, bus: AudioBusId = 'mechanics', priority: VoicePriority = 'sting'): void {
    const ctx = this.context;
    const busInput = this.buses[bus]?.input;
    if (!ctx || !busInput) return;

    // Budget first (SPEC 12 §6): each spec voice counts for the spec's full
    // duration. Refused requests never touch the graph.
    const voiceCount = Math.max(1, spec.voices.length);
    const allocationId = this.budget.allocate(priority, voiceCount, () => {
      if (allocationId !== null) this.evictOneShot(allocationId);
    });
    if (allocationId === null) return;

    // `delayS` (Armonía Cero's leading silence, SPEC 12 §5) shifts the whole
    // one-shot later — envelope AND node starts — so the delay is true
    // silence, not a fade-in.
    const t0 = ctx.currentTime + (spec.delayS ?? 0);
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

    const nodes: StoppableNode[] = [];
    for (const voice of spec.voices) {
      for (const node of this.startVoiceNodes(ctx, voice, voice.gain, toneGain, v0, vEnd)) {
        nodes.push(node);
      }
    }

    // Natural end: free the budget a touch after the release tail. The timer
    // never re-fires (one-shot registry entry is removed with it).
    const cleanupTimer = setTimeout(() => {
      this.oneShots.delete(allocationId);
      this.budget.release(allocationId);
    }, (spec.delayS ?? 0) * 1000 + spec.durationS * 1000 + 100);
    this.oneShots.set(allocationId, { nodes, cleanupTimer });
  }

  /** Eviction of an in-flight one-shot: hard-stop its nodes now. */
  private evictOneShot(allocationId: number): void {
    const entry = this.oneShots.get(allocationId);
    if (!entry) return;
    this.oneShots.delete(allocationId);
    clearTimeout(entry.cleanupTimer);
    for (const node of entry.nodes) {
      try {
        node.stop(this.context?.currentTime ?? 0);
      } catch {
        /* already stopped */
      }
    }
  }

  // -- Spatial world emitters (RF-116, SPEC 12 §2) --------------------------

  /**
   * Create/update one sustained spatial emitter voice. `spec: null` (or an
   * empty recipe) releases the voice instead — emitters deactivate, fall
   * out of the audible cap or beyond range. Gain/pan glide via
   * `setTargetAtTime` so per-frame updates are click-free. No-op (state
   * kept) before the first gesture / without Web Audio: the next update
   * after initialization creates the voice.
   *
   * `options.bus` overrides the destination bus (the stratum ambiences
   * reuse this node family on the ambient bus with a SLOW `smoothingS` —
   * crossfade/3 as the time constant, so gains reach ~95% of their target
   * after `crossfadeS` without any sample discontinuity).
   *
   * `options.priority` declares the voice-budget tier for the sustained
   * voice (default `spatial`, the lowest — SPEC 12 §6): the stratum
   * ambiences declare `ambience`, so distant world emitters are stolen
   * before the soundscape beds.
   */
  updateSpatialEmitter(
    id: string,
    spec: SustainedVoiceSpec | null,
    gain: number,
    pan: number,
    options: { bus?: AudioBusId; smoothingS?: number; priority?: VoicePriority } = {},
  ): void {
    const ctx = this.context;
    if (!ctx) return; // pre-gesture / unsupported: nothing to build yet
    if (!spec || spec.voices.length === 0) {
      this.releaseSpatialEmitter(id);
      return;
    }

    let voice = this.spatialVoices.get(id);
    // Recipe change (band/Hz can't change at runtime, but stay safe): rebuild.
    if (voice && voice.spec !== spec) {
      this.releaseSpatialEmitter(id);
      voice = undefined;
    }
    const smoothing = options.smoothingS ?? SPATIAL_EMITTERS_CONFIG.smoothingS;
    if (!voice) {
      const busInput = this.buses[options.bus ?? SPATIAL_EMITTERS_CONFIG.bus]?.input;
      if (!busInput) return;
      // Budget the sustained voice before building nodes (SPEC 12 §6):
      // refused (budget locked by same/higher priority) → no voice this
      // call; the mixers simply retry on a later update.
      const allocationId = this.budget.allocate(
        options.priority ?? 'spatial',
        Math.max(1, spec.voices.length),
        () => this.releaseSpatialEmitter(id),
      );
      if (allocationId === null) return;
      const gainNode = ctx.createGain();
      gainNode.gain.value = 0; // fade in via the first update below
      let tail: AudioNodeLike = gainNode;
      if (spec.filterHz !== undefined) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = Math.max(20, spec.filterHz);
        gainNode.connect(filter);
        tail = filter;
      }
      let panner: StereoPannerNodeLike | null = null;
      if (ctx.createStereoPanner) {
        panner = ctx.createStereoPanner();
        panner.pan.value = 0;
        tail.connect(panner);
        tail = panner;
      }
      tail.connect(busInput);

      const oscillators: StoppableNode[] = [];
      const t0 = ctx.currentTime;
      for (const voiceDef of spec.voices) {
        for (const node of this.startVoiceNodes(ctx, voiceDef, voiceDef.gain * spec.gain, gainNode, t0, null)) {
          oscillators.push(node);
        }
      }
      voice = { spec, gain: gainNode, panner, oscillators, allocationId };
      this.spatialVoices.set(id, voice);
    }

    voice.gain.gain.setTargetAtTime(Math.max(0, gain), ctx.currentTime, smoothing);
    voice.panner?.pan.setTargetAtTime(pan, ctx.currentTime, smoothing);
  }

  /**
   * Release one emitter voice: fade to silence over the release tail and
   * stop the oscillators after it. Idempotent; unknown ids are no-ops.
   */
  releaseSpatialEmitter(id: string): void {
    const voice = this.spatialVoices.get(id);
    if (!voice || !this.context) return;
    this.spatialVoices.delete(id);
    this.budget.release(voice.allocationId);
    const ctx = this.context;
    const tail = SPATIAL_EMITTERS_CONFIG.releaseTailS;
    const now = ctx.currentTime;
    try {
      voice.gain.gain.setTargetAtTime(0, now, tail / 4);
    } catch {
      /* scheduling on a closing context: fall through to the stops */
    }
    for (const osc of voice.oscillators) {
      try {
        osc.stop(now + tail);
      } catch {
        /* already stopped */
      }
    }
  }

  /** Release every spatial emitter voice (pause / level teardown). */
  releaseAllSpatialEmitters(): void {
    for (const id of [...this.spatialVoices.keys()]) {
      this.releaseSpatialEmitter(id);
    }
  }

  /** Number of live spatial emitter voices (diagnostics / tests). */
  get spatialVoiceCount(): number {
    return this.spatialVoices.size;
  }

  /** Full teardown (tests, HMR). Detaches gestures and closes the context. */
  dispose(): void {
    this.detachGesture();
    if (this.context && this.context.state !== 'closed') {
      void this.context.close().catch(() => {
        /* already closed races are harmless */
      });
    }
    for (const entry of this.oneShots.values()) clearTimeout(entry.cleanupTimer);
    this.oneShots = new Map();
    this.budget.releaseAll(); // no evictions during teardown
    this.context = null;
    this.buses = {};
    this.master = null;
    this.compressor = null;
    this.spatialVoices = new Map();
    this.cachedNoiseBuffer = null;
  }

  // -- internals ------------------------------------------------------------

  /**
   * Starts one voice (oscillator, or looping noise buffer for
   * `type: 'noise'`) into `destination` through its per-voice gain, with
   * the optional AM tremolo LFO. `stopAt: null` = sustained (the caller
   * stops the returned nodes); a number stops each node at that time.
   * Returns every started node so the caller can stop them.
   */
  private startVoiceNodes(
    ctx: AudioContextLike,
    voice: { type: OscillatorType | 'noise'; freqHz: number; detuneCents?: number; amHz?: number; amDepth?: number },
    baseGain: number,
    destination: AudioNodeLike,
    t0: number,
    stopAt: number | null,
  ): StoppableNode[] {
    const voiceGain = ctx.createGain();
    voiceGain.gain.value = baseGain;
    voiceGain.connect(destination);
    const nodes: StoppableNode[] = [];

    if (voice.type === 'noise') {
      const source = ctx.createBufferSource();
      source.buffer = this.noiseBuffer(ctx);
      source.loop = true;
      source.connect(voiceGain);
      source.start(t0);
      nodes.push(source);
    } else {
      const osc = ctx.createOscillator();
      osc.type = voice.type;
      osc.frequency.setValueAtTime(voice.freqHz, t0);
      if (voice.detuneCents) osc.detune.value = voice.detuneCents;
      osc.connect(voiceGain);
      osc.start(t0);
      nodes.push(osc);
    }

    if (voice.amHz !== undefined && voice.amDepth !== undefined && voice.amDepth > 0) {
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = voice.amHz;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = voice.amDepth * baseGain;
      lfo.connect(lfoGain);
      lfoGain.connect(voiceGain.gain);
      lfo.start(t0);
      nodes.push(lfo);
    }

    if (stopAt !== null) {
      for (const node of nodes) node.stop(stopAt);
    }
    return nodes;
  }

  /**
   * Engine-generated brown noise (integrated white, ~2 s loop): the
   * ambience texture source — zero shipped samples (RF-115 budget).
   * Generated once per context and cached.
   */
  private noiseBuffer(ctx: AudioContextLike): AudioBufferLike {
    if (this.cachedNoiseBuffer) return this.cachedNoiseBuffer;
    const seconds = 2;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      // One-pole integrator: brown noise; the 3.5 factor restores ~full scale.
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
    this.cachedNoiseBuffer = buffer;
    return buffer;
  }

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
