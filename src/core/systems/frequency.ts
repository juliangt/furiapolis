/**
 * Pure frequency system — SPEC 03 (Diapasón Cronométrico).
 *
 * Zero three.js / React / Rapier imports; rules only, state held by callers
 * (`toolStore`). Config values come from `core/config/frequency.config.ts`.
 *
 * All functions are pure: they take explicit inputs and return explicit
 * results, never mutating arguments. Capture completion applies to a slot
 * ONLY at commit time (SPEC 03 §7 case 5), so dying mid-channel simply
 * never commits and checkpoint slot content is preserved.
 */

import { FREQUENCY_CONFIG, type Band, type Phase } from '../config';

// ---------------------------------------------------------------------------
// Domain model (SPEC 03 §1)
// ---------------------------------------------------------------------------

/** A captured frequency sample (SPEC 03 §1). */
export interface FrequencySample {
  /** Exact captured value in Hz (e.g. 18.5). */
  hz: number;
  /** 1 = normal, -1 = inverted (toggle via `invertPhase`). */
  phase: Phase;
  /**
   * Derived from `hz` via `classifyBand`; `null` = SPECIAL sample (SPEC 03
   * §1.2): the 0 Hz braking sample (RF-017) or an out-of-band value. Special
   * samples render white and standard receivers reject them.
   */
  band: Band | null;
  /** Origin emitter node id (for special rules). */
  sourceId: string;
}

/** State of a single Diapasón slot (SPEC 03 §2). */
export type SlotState =
  | { kind: 'locked' }
  | { kind: 'empty' }
  | { kind: 'filled'; sample: FrequencySample };

/** Declarative node definition registered by the level (SPEC 03 §1). */
export interface FrequencyNodeDef {
  id: string;
  role: 'emisor' | 'receptor';
  /** Receptors: accepted bands. A multi-band receiver accepts any of them. */
  bandsAccepted?: readonly Band[];
  /**
   * Receptors: declare the node as a tractable rail section / brake that
   * accepts ONLY the special 0 Hz sample (RF-017 / SPEC 03 §1.2 — N3's
   * tractable rail sections). Standard receivers never accept it.
   */
  acceptsZeroHz?: boolean;
  /**
   * Receptors: accept SPECIAL out-of-band samples (band `null`, SPEC 03
   * §1.2 — e.g. the boss Heart's chaotic frequency, SPEC 08 §4 RF-072).
   * Off by default: standard receivers reject them with `invalid-frequency`
   * (SPEC 03 §1.1). Distinct from `acceptsZeroHz`, which is exclusive to
   * the 0 Hz brake sample.
   */
  acceptsSpecial?: boolean;
  /** Emitters: emitted frequency in Hz. */
  baseHz?: number;
  /** Per-band effect table for multi-band receptors (SPEC 03 §7 case 6). */
  effectByBand?: Partial<Record<Band, ReceptorEffect>>;
  /** Interaction range override in m. */
  range?: number;
}

/** Declarative receptor effect (SPEC 03 §1). */
export interface ReceptorEffect {
  speedScale?: number;
  direction?: 1 | -1;
  targetState?: string;
  onInjected?: string;
}

/**
 * Typed rejection reasons. Terminology follows SPEC 03 §3.1–3.2 and §7.
 * `0hz` is the special braking sample (RF-017), only valid for nulificador
 * nodes — standard receivers reject it.
 */
export type RejectionReason =
  /** Capture target is not an emitter (mechanisms / receptors). */
  | 'not-emitter'
  /** Inject target is not a receptor (emitters / mechanisms). */
  | 'not-receptor'
  /** Emitter stopped or inactive (SPEC 03 §7 case 1: cancel capture). */
  | 'inactive-emitter'
  /** Inject target receptor is playing an animation (§7 case 2). */
  | 'busy'
  /** Sample band ∉ receiver `bandsAccepted`. */
  | 'band-mismatch'
  /** Target out of interaction range. */
  | 'out-of-range'
  /** Active slot is not filled (inject requires a full active slot). */
  | 'empty-slot'
  /** Sample is the special 0 Hz braking sample (RF-017). */
  | '0hz'
  /** Out-of-band Hz (0 < hz < 10, gaps, > 120): invalid for standard receptors. */
  | 'invalid-frequency'
  /** Diapasón locked by the Vigía screech (chillido). */
  | 'locked-diapason'
  /** Pulse: Stability below the cost (SPEC 03 §3.4). */
  | 'insufficient-stability'
  /** Line of sight blocked by scenery — no acting through walls (RF-057). */
  | 'blocked';

export type ValidationResult = { ok: true } | { ok: false; reason: RejectionReason };

// ---------------------------------------------------------------------------
// Bands (SPEC 03 §1.1)
// ---------------------------------------------------------------------------

/**
 * Classify a Hz value into its band. Returns `null` for 0 Hz (special
 * braking sample) and for out-of-band gaps (only special samples live
 * there; invalid for standard receivers).
 */
export function classifyBand(hz: number): Band | null {
  if (hz <= 0) return null;
  for (const band of FREQUENCY_CONFIG.bands) {
    if (hz >= band.minHz && hz <= band.maxHz) return band.id;
  }
  return null;
}

/** True when `hz` is the special 0 Hz braking sample (RF-017). */
export function isZeroHz(hz: number): boolean {
  return hz === 0;
}

// ---------------------------------------------------------------------------
// Capture — Absorber (SPEC 03 §3.1, §7 cases 1 & 5)
// ---------------------------------------------------------------------------

/** Minimal emitter state needed to validate (and keep validating) a capture. */
export interface EmitterState {
  def: Pick<FrequencyNodeDef, 'id' | 'role' | 'baseHz'>;
  /** Whether the emitter mechanism is currently running. */
  active: boolean;
}

/**
 * Validate starting (or continuing) a capture from `emitter`.
 * Re-validating each frame with the same function is how SPEC 03 §7 case 1
 * is enforced: when the emitter stops mid-channel this returns
 * `{ ok: false, reason: 'inactive-emitter' }` and the caller cancels.
 */
export function validateCapture(emitter: EmitterState): ValidationResult {
  if (emitter.def.role !== 'emisor') return { ok: false, reason: 'not-emitter' };
  if (!emitter.active) return { ok: false, reason: 'inactive-emitter' };
  return { ok: true };
}

/** An in-flight capture: holds data, touches no slots until commit. */
export interface CaptureSession {
  emitterId: string;
  sample: FrequencySample;
}

/**
 * Build the sample produced by finishing a capture. Callers own the 0.8 s
 * channeling timer; this only packages the result.
 */
export function createCapture(emitter: EmitterState): CaptureSession {
  const hz = emitter.def.baseHz ?? 0;
  // `null` for the nullifier emitter's 0 Hz (RF-017) — a special sample
  // outside every band (SPEC 03 §1.2), never faked into a real band.
  const band = classifyBand(hz);
  return {
    emitterId: emitter.def.id,
    sample: { hz, phase: 1, band, sourceId: emitter.def.id },
  };
}

/**
 * Commit a finished capture into the slots, returning new slot states.
 * SPEC 03 §2: with all slots filled, Absorb overwrites the ACTIVE slot only
 * (never an inactive one). SPEC 03 §7 case 5: this runs only at commit
 * time, so a death mid-channel (no commit) preserves checkpoint content.
 */
export function commitCapture(
  slots: readonly SlotState[],
  activeIndex: number,
  capture: CaptureSession,
): SlotState[] {
  // A locked slot cannot receive a sample (SPEC 03 §2: locked until unlock).
  if (slots[activeIndex]?.kind === 'locked') return [...slots];
  const next = [...slots];
  next[activeIndex] = { kind: 'filled', sample: capture.sample };
  return next;
}

// ---------------------------------------------------------------------------
// Inject (SPEC 03 §3.2, §7 cases 2 & 6)
// ---------------------------------------------------------------------------

/** Minimal receptor state needed to validate an injection. */
export interface ReceptorState {
  def: Pick<FrequencyNodeDef, 'id' | 'role' | 'bandsAccepted' | 'acceptsZeroHz' | 'acceptsSpecial'>;
  /** Whether the receptor's mechanism animation is currently running. */
  busy: boolean;
}

/**
 * Validate injecting the active slot's sample into `receptor`.
 * Validation order follows SPEC 03 §3.2: ① target type → ② in range →
 * ③ active slot filled → ④ band ∈ bandsAccepted. Because this is pure and returns before any
 * effect runs, a `busy` rejection can never break the running animation
 * (§7 case 2). Multi-band receptors accept any listed band (§7 case 6).
 */
export function validateInject(
  receptor: ReceptorState,
  slot: SlotState,
  inRange: boolean,
): ValidationResult {
  if (receptor.def.role !== 'receptor') return { ok: false, reason: 'not-receptor' };
  if (!inRange) return { ok: false, reason: 'out-of-range' };
  if (slot.kind !== 'filled') return { ok: false, reason: 'empty-slot' };
  if (receptor.busy) return { ok: false, reason: 'busy' };

  // 0 Hz (RF-017 / SPEC 03 §1.2): standard receivers reject it with `0hz`;
  // only receptors declaring `acceptsZeroHz` (N3 tractable rail sections)
  // accept it — and exclusively it (a banded sample is a band mismatch).
  if (isZeroHz(slot.sample.hz)) {
    return receptor.def.acceptsZeroHz === true
      ? { ok: true }
      : { ok: false, reason: '0hz' };
  }

  // Out-of-band samples (0 < hz < 10, band gaps, > 120) are invalid for
  // every receptor (SPEC 03 §1.1) UNLESS it declares `acceptsSpecial`
  // (RF-072: the Heart consumes the chaotic white sample).
  const band = classifyBand(slot.sample.hz);
  if (band === null) {
    return receptor.def.acceptsSpecial === true
      ? { ok: true }
      : { ok: false, reason: 'invalid-frequency' };
  }

  const accepted = receptor.def.bandsAccepted;
  if (!accepted || accepted.length === 0) return { ok: false, reason: 'band-mismatch' };
  if (!accepted.includes(band)) return { ok: false, reason: 'band-mismatch' };

  return { ok: true };
}

/**
 * Look up the per-band effect of a multi-band receptor (SPEC 03 §7 case 6).
 * Returns `undefined` when the receptor has no effect table for that band;
 * special samples (`band === null`, SPEC 03 §1.2) never table an effect —
 * 0 Hz consumers react to the `frequency:injected` event instead.
 */
export function effectForBand(def: FrequencyNodeDef, band: Band | null): ReceptorEffect | undefined {
  return band === null ? undefined : def.effectByBand?.[band];
}

// ---------------------------------------------------------------------------
// Invert phase (SPEC 03 §3.3)
// ---------------------------------------------------------------------------

/** Toggle the sample's phase between 1 and -1 (no cost). */
export function invertPhase(sample: FrequencySample): FrequencySample {
  return { ...sample, phase: (sample.phase === 1 ? -1 : 1) as Phase };
}

// ---------------------------------------------------------------------------
// Discard sample (SPEC 03 §2.1, RF-058)
// ---------------------------------------------------------------------------

/**
 * Empty the ACTIVE slot, discarding its captured content (RF-058: no cost,
 * no cooldown — a filled slot stays filled until overwritten or discarded).
 * Returns the SAME array reference when nothing changes (empty or locked
 * active slot → no-op) so the store can skip the write, mirroring
 * `commitCapture`'s contract.
 */
export function discardActiveSample(
  slots: readonly SlotState[],
  activeIndex: number,
): SlotState[] {
  if (slots[activeIndex]?.kind !== 'filled') return [...slots];
  const next = [...slots];
  next[activeIndex] = { kind: 'empty' };
  return next;
}

// ---------------------------------------------------------------------------
// Targeting — overlapped emitters (SPEC 03 §4, §7 case 3)
// ---------------------------------------------------------------------------

/** A targeting candidate with its angular distance to the reticle center. */
export interface TargetCandidate<T> {
  target: T;
  /** Angular distance in rad; smaller = closer to the reticle center. */
  angularDistance: number;
}

/**
 * Pick the current target: smallest angular distance to the reticle center
 * wins (SPEC 03 §7 case 3). Returns `null` when no candidate is in range.
 */
export function selectTarget<T>(candidates: readonly TargetCandidate<T>[]): T | null {
  let best: TargetCandidate<T> | null = null;
  for (const candidate of candidates) {
    if (candidate.angularDistance < 0) continue;
    if (best === null || candidate.angularDistance < best.angularDistance) best = candidate;
  }
  return best?.target ?? null;
}

// ---------------------------------------------------------------------------
// Resonance Pulse (SPEC 03 §3.4, §7 case 4)
// ---------------------------------------------------------------------------

/** Result of applying a pulse: new stability; slots are NEVER returned. */
export type PulseResult =
  | { ok: true; stability: number }
  | { ok: false; reason: 'insufficient-stability'; stability: number };

/**
 * Apply a Resonance Pulse: pay the Stability cost. Pure — the caller owns
 * slot state and this function never sees it, so slots cannot change even
 * when they are all filled (SPEC 03 §7 case 4).
 */
export function applyPulse(stability: number): PulseResult {
  const cost = FREQUENCY_CONFIG.pulse.cost;
  if (stability < cost) return { ok: false, reason: 'insufficient-stability', stability };
  return { ok: true, stability: stability - cost };
}

// ---------------------------------------------------------------------------
// Slot unlock rules (SPEC 03 §2)
// ---------------------------------------------------------------------------

/**
 * Build the initial slot states for a given number of unlocked slots:
 * first `unlockedCount` slots empty, the rest locked.
 */
export function createSlots(unlockedCount: number): SlotState[] {
  const { count } = FREQUENCY_CONFIG.slots;
  return Array.from({ length: count }, (_, i) =>
    i < unlockedCount ? ({ kind: 'empty' } as SlotState) : ({ kind: 'locked' } as SlotState),
  );
}

/**
 * How many slots are unlocked after completing `nodeId` (SPEC 03 §2:
 * slot 0 from N1, slot 1 after N2, slot 2 after N5).
 */
export function unlockedSlotCount(completedNodes: readonly string[]): number {
  const { unlockAtNode } = FREQUENCY_CONFIG.slots;
  let count = 0;
  for (const node of unlockAtNode) {
    if (node === 'N1' || completedNodes.includes(node)) count += 1;
  }
  return count;
}

/**
 * Raise the unlocked-slot count to `unlockedSlots` (slot-upgrade interlude,
 * RF-088 / issue #41 part 5): slots below the target that were locked
 * become EMPTY (captured content is never touched), everything else keeps
 * its state, and the target is absolute so a replayed grant can never
 * regress the count. Returns the SAME array reference when nothing changes
 * (the store skips the write, mirroring `commitCapture`'s contract).
 */
export function expandUnlockedSlots(slots: SlotState[], unlockedSlots: number): SlotState[] {
  const { count } = FREQUENCY_CONFIG.slots;
  const target = Math.max(0, Math.min(count, Math.floor(unlockedSlots)));
  let changed = false;
  const next = slots.map((slot, i) => {
    if (i < target && slot.kind === 'locked') {
      changed = true;
      return { kind: 'empty' } as SlotState;
    }
    return slot;
  });
  return changed ? next : slots;
}
