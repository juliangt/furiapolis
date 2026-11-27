/**
 * Pure Boss Phase-3 "El Pulso de Diez Horas" math (RF-072 / RF-073, SPEC 08
 * §4 — E16 part 5, issue #17).
 *
 * Zero three.js / React / Rapier imports: deterministic rules only — same
 * pattern as `bossPhases.ts` and `heatWave.ts`. The scene-side beat entity
 * (`entities/MolochPhase3.tsx`) owns the mutable state objects in refs and
 * advances them on the GAME clock (RF-137); nothing here knows about the
 * scene.
 *
 * Two concerns:
 * 1. BEAT WINDOWS — each `heartbeat` attack timer fires a beat that opens
 *    (a) an inverted-gravity pulse for `pulseDurationS` and (b) the chaotic
 *    absorb window (`absorbWindowS` post-beat, §4: "solo puede absorberse
 *    durante la ventana de latido"). Independent decrementing timers.
 * 2. VICTORY SEQUENCE — the taught absorb → invert (at the central
 *    Station) → project order (§4). Each credit advances an index; a
 *    projection (injection into the Heart receptor) resolves to VICTORY
 *    only when the full order was credited AND the sample is still
 *    phase-inverted — anything else is the "inyectar sin invertir"
 *    contragolpe: BACKLASH (massive wave + extra inverted gravity, legible,
 *    non-lethal) and the sequence resets to step 0.
 */

// ---------------------------------------------------------------------------
// Beat windows
// ---------------------------------------------------------------------------

/** Beat tunables (all from `core/config/boss.config.ts` → `phase3`). */
export interface Phase3BeatConfig {
  /** Seconds the inverted-gravity pulse stays open per beat (§4: 3 s). */
  pulseDurationS: number;
  /** Seconds the chaotic emitter stays active after the beat (§4: 2 s). */
  absorbWindowS: number;
  /** Seconds the punishment's extra inverted gravity lasts (§4: 2 s). */
  backlashGravityS: number;
}

/** Mutable per-beat timer state (owned by the scene conductor — rule 1). */
export interface Phase3BeatTimers {
  /** Seconds left of the current beat's inverted-gravity pulse (0 = off). */
  pulseLeftS: number;
  /** Seconds left of the current beat's chaotic absorb window (0 = closed). */
  absorbLeftS: number;
  /** Seconds left of a punishment's extra inverted gravity (0 = off). */
  backlashLeftS: number;
}

/** Fresh timers: no pulse, closed window, no backlash. */
export function resetPhase3BeatTimers(): Phase3BeatTimers {
  return { pulseLeftS: 0, absorbLeftS: 0, backlashLeftS: 0 };
}

/** A heartbeat fired: open the pulse and the absorb window simultaneously. */
export function startPhase3Beat(
  timers: Phase3BeatTimers,
  cfg: Pick<Phase3BeatConfig, 'pulseDurationS' | 'absorbWindowS'>,
): void {
  timers.pulseLeftS = cfg.pulseDurationS;
  timers.absorbLeftS = cfg.absorbWindowS;
}

/** The wrong-order punishment: extra inverted gravity for `backlashGravityS`. */
export function startPhase3Backlash(
  timers: Phase3BeatTimers,
  backlashGravityS: number,
): void {
  timers.backlashLeftS = backlashGravityS;
}

/**
 * Advance all beat timers by `deltaS` (game clock). Mutates in place
 * (frame-cheap); clamps at 0 — timers never go negative.
 */
export function tickPhase3BeatTimers(timers: Phase3BeatTimers, deltaS: number): void {
  timers.pulseLeftS = Math.max(0, timers.pulseLeftS - deltaS);
  timers.absorbLeftS = Math.max(0, timers.absorbLeftS - deltaS);
  timers.backlashLeftS = Math.max(0, timers.backlashLeftS - deltaS);
}

/** True while the beat's inverted-gravity pulse zone should be enabled. */
export function isPhase3PulseActive(timers: Phase3BeatTimers): boolean {
  return timers.pulseLeftS > 0;
}

/** True while the chaotic frequency may be absorbed (§4: the 2 s window). */
export function isPhase3AbsorbWindowOpen(timers: Phase3BeatTimers): boolean {
  return timers.absorbLeftS > 0;
}

/** True while the punishment's extra inverted gravity should be enabled. */
export function isPhase3BacklashActive(timers: Phase3BeatTimers): boolean {
  return timers.backlashLeftS > 0;
}

/** Tunables of the rule-6 upward impulse (from `BOSS_CONFIG.phase3.pulseZone`). */
export interface Phase3ImpulseConfig {
  /** Impulse scale × base gravity = published acceleration (§6 rule 6: 0.5). */
  impulseScale: number;
  /** Soft cap: the impulse shuts off above this capsule height (m). */
  ceilingYM: number;
}

/**
 * Upward acceleration the controller stacks on gravity this frame (SPEC 08
 * §6 rule 6, issue #132): `impulseScale × baseGravity` while the pulse is
 * active AND the player is still below the soft ceiling — above it the
 * impulse shuts off, so the float toward the Heart stays bounded and the
 * player drifts back down on the pulse's 0.3× gravity. Zero when inactive.
 */
export function phase3UpwardImpulseMps2(
  active: boolean,
  playerYM: number,
  baseGravity: number,
  cfg: Phase3ImpulseConfig,
): number {
  if (!active) return 0;
  if (playerYM > cfg.ceilingYM) return 0;
  return cfg.impulseScale * baseGravity;
}

// ---------------------------------------------------------------------------
// Victory sequence (RF-073: absorb → invert at the Station → project)
// ---------------------------------------------------------------------------

/** Ordered sequence steps (the visual marks mirror this order 1:1). */
export type Phase3StepId = 'absorb' | 'invert' | 'project';
export const PHASE3_STEPS: readonly Phase3StepId[] = ['absorb', 'invert', 'project'];

/** Mutable sequence progress (owned by the scene conductor — rule 1). */
export interface Phase3SequenceState {
  /** Index into `PHASE3_STEPS` of the NEXT expected step. */
  stepIndex: number;
  /** True once the projection resolved to VICTORY (latched). */
  complete: boolean;
}

/** Fresh sequence: nothing credited, step 0 (absorb) expected. */
export function initialPhase3Sequence(): Phase3SequenceState {
  return { stepIndex: 0, complete: false };
}

/** Reset after a backlash: the player starts over at absorb (non-lethal). */
export function resetPhase3Sequence(): Phase3SequenceState {
  return initialPhase3Sequence();
}

/** Inputs for crediting the ABSORB step. */
export interface Phase3AbsorbInput {
  /** Emitter the sample came from (`frequency:absorbed.sourceId`). */
  sourceId: string;
  /** Configured chaotic Heart emitter id. */
  expectedSourceId: string;
}

/**
 * Credit step 0 (absorb). Only the configured chaotic Heart sample counts;
 * anything else (or out of order) leaves the state untouched. Returns the
 * SAME object when unchanged (diff-friendly), a new one on advance.
 */
export function creditPhase3Absorb(
  state: Phase3SequenceState,
  input: Phase3AbsorbInput,
): Phase3SequenceState {
  if (state.complete || state.stepIndex !== 0) return state;
  if (input.sourceId !== input.expectedSourceId) return state;
  return { stepIndex: 1, complete: false };
}

/** Inputs for crediting the INVERT step. */
export interface Phase3InvertInput {
  /** Whether the phase toggle happened inside the Station's mark radius. */
  atStation: boolean;
  /** Active slot's sample source (`toolStore` read at the toggle). */
  sourceId: string;
  /** Sample phase AFTER the toggle (step needs the inverted phase −1). */
  phase: 1 | -1;
  /** Configured chaotic Heart emitter id. */
  expectedSourceId: string;
}

/**
 * Credit step 1 (invert): the player must toggle the chaotic sample's phase
 * to −1 while standing at the central Station (the marks teach this —
 * RF-073). Inverting elsewhere or another sample is not credited (no
 * punishment — it simply does not advance).
 */
export function creditPhase3Invert(
  state: Phase3SequenceState,
  input: Phase3InvertInput,
): Phase3SequenceState {
  if (state.complete || state.stepIndex !== 1) return state;
  if (!input.atStation) return state;
  if (input.sourceId !== input.expectedSourceId) return state;
  if (input.phase !== -1) return state;
  return { stepIndex: 2, complete: false };
}

/** Projection resolution outcomes (§4). */
export type Phase3ProjectionOutcome = 'victory' | 'backlash' | 'ignored';

/** Inputs for resolving a projection (injection into the Heart receptor). */
export interface Phase3ProjectionInput {
  /** Injected sample source (`frequency:injected.sourceId` equivalent). */
  sourceId: string;
  /** Injected sample phase. */
  phase: 1 | -1;
  /** Receptor that accepted the injection. */
  receptorId: string;
  /** Configured Heart receptor + chaotic emitter ids. */
  expectedReceptorId: string;
  expectedSourceId: string;
}

/**
 * Resolve an accepted injection into the Heart receptor (§4):
 * - correct receptor + chaotic source + full credited order + phase −1 →
 *   VICTORY (Armonía Cero);
 * - otherwise (inject without invert, inverted away from the Station,
 *   double-inverted sample) → BACKLASH and the sequence resets (legible,
 *   non-lethal);
 * - anything not addressed to the Heart receptor/chaotic sample is IGNORED
 *   (standard inject validation already rejects foreign samples upstream —
 *   this is a belt-and-braces filter, never a punishment).
 */
export function resolvePhase3Projection(
  state: Phase3SequenceState,
  input: Phase3ProjectionInput,
): { state: Phase3SequenceState; outcome: Phase3ProjectionOutcome } {
  if (input.receptorId !== input.expectedReceptorId) {
    return { state, outcome: 'ignored' };
  }
  if (input.sourceId !== input.expectedSourceId) {
    return { state, outcome: 'ignored' };
  }
  if (state.complete) return { state, outcome: 'ignored' };
  if (state.stepIndex === 2 && input.phase === -1) {
    return { state: { stepIndex: 3, complete: true }, outcome: 'victory' };
  }
  // Wrong order (the §4 "inyectar sin invertir" contragolpe) — reset.
  return { state: resetPhase3Sequence(), outcome: 'backlash' };
}
