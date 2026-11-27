/**
 * Pure camera impact feedback math (issue #184): trauma-driven shake and an
 * FOV impulse on major gameplay events (Resonance Pulse, damage, boss
 * attacks). No three.js / React / Rapier dependencies so the decay and
 * shake curves are unit-testable in isolation; the rig in
 * `scene/CameraRig.tsx` applies it per frame.
 *
 * Model: classic trauma scale (trauma ∈ [0, 1], shake ∝ trauma²) with a
 * linear trauma decay and an exponentially decaying signed FOV kick. All
 * magnitudes are additive offsets on top of the rig's own pose — the pure
 * math never touches the camera directly.
 */

import { clamp } from './orbitalCameraMath';

/** Strength of a single impact event. `fovKickDeg` is signed (+ = tighten). */
export interface CameraImpactStrength {
  /** Trauma added by the event (clamped to [0, 1]). */
  trauma: number;
  /** Instant FOV impulse in degrees (negative = widen/punch-out). */
  fovKickDeg: number;
}

export interface CameraImpactConfig {
  /** Linear trauma decay per second (1/s). */
  traumaDecayPerS: number;
  /** Exponential FOV-kick decay per second (1/s): kick · e^(−rate·t). */
  fovKickDecayPerS: number;
  /** Shake oscillation frequency (Hz). */
  shakeFrequencyHz: number;
  /** Peak positional shake at full trauma (m). */
  shakeMaxOffsetM: number;
}

export interface CameraImpactState {
  /** Trauma in [0, 1]. */
  trauma: number;
  /** Current (signed) FOV impulse, deg. */
  fovKickDeg: number;
  /** Elapsed impact-clock time (s), drives the shake oscillators. */
  timeS: number;
}

export function createCameraImpactState(): CameraImpactState {
  return { trauma: 0, fovKickDeg: 0, timeS: 0 };
}

/**
 * Adds one event's strength to the state: trauma accumulates clamped to 1,
 * FOV kicks accumulate signed (a burst of events compounds, bounded by the
 * decays).
 */
export function triggerCameraImpact(
  state: CameraImpactState,
  strength: CameraImpactStrength,
  /** Optional scalar applied to both channels (e.g. damage amount scaling). */
  scale: number = 1,
): void {
  state.trauma = clamp(state.trauma + Math.abs(strength.trauma) * scale, 0, 1);
  state.fovKickDeg += strength.fovKickDeg * scale;
}

/**
 * Advances the decay one frame: trauma decays linearly to 0, the FOV kick
 * decays exponentially (never flips sign through the decay). Also advances
 * the shake clock. dt ≤ 0 is a no-op except for the clock.
 */
export function stepCameraImpact(
  state: CameraImpactState,
  dt: number,
  config: CameraImpactConfig,
): void {
  if (dt > 0) {
    state.trauma = clamp(state.trauma - config.traumaDecayPerS * dt, 0, 1);
    state.fovKickDeg *= Math.exp(-config.fovKickDecayPerS * dt);
  }
  state.timeS += Math.max(dt, 0);
}

/** Phase offsets per shake axis so the three oscillators don't align. */
const SHAKE_PHASES = [0, 2.094, 4.189] as const;

/**
 * Positional shake offset (m) at the current trauma: each axis is a sine
 * oscillator at `shakeFrequencyHz` with a distinct phase, all scaled by
 * trauma² (the classic trauma curve — small trauma barely shakes, full
 * trauma shakes hard). Exactly zero at zero trauma.
 */
export function cameraImpactShakeOffsetM(
  state: CameraImpactState,
  config: CameraImpactConfig,
): { x: number; y: number; z: number } {
  const amplitude = config.shakeMaxOffsetM * state.trauma * state.trauma;
  const omega = 2 * Math.PI * config.shakeFrequencyHz * state.timeS;
  // `+ 0` normalizes the -0 that 0 · sin(negative) produces.
  return {
    x: amplitude * Math.sin(omega + SHAKE_PHASES[0]) + 0,
    y: amplitude * Math.sin(omega + SHAKE_PHASES[1]) + 0,
    z: amplitude * Math.sin(omega + SHAKE_PHASES[2]) + 0,
  };
}

/** Current FOV impulse (deg, signed) — the rig adds it to the blended FOV. */
export function cameraImpactFovKickDeg(state: CameraImpactState): number {
  return state.fovKickDeg;
}

/**
 * Damage scaling (issue #184): `harmony:damaged` payloads carry the raw
 * stability amount. Normal hits cost ~10–25 stability, so 25 maps to full
 * strength; tiny grazes still land at 25 % and big hits cap at 1.
 */
export function damageImpactScale(amount: number): number {
  return clamp(amount / 25, 0.25, 1);
}
