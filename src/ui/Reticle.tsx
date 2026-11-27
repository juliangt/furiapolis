import { useEffect, useRef, useState } from 'react';
import {
  REJECTION_REASON_LABELS,
  RETICLE_HZ_CONFIG,
  RETICLE_MAGNET_CONFIG,
  TOOL_HUD_LABELS,
} from '@/core/config';
import { gameEvents } from '@/core/events';
import {
  getReticleMagnetSnapshot,
  getTargetingSnapshot,
  subscribeReticleMagnet,
  subscribeTargeting,
  type ReticleMagnetSnapshot,
  type TargetingSnapshot,
} from '@/core/systems/targeting';
import './ui.css';

/** Duration of the transient invert/pulse reticle flashes, in ms. */
const FLASH_MS = 250;

/**
 * Frequency reticle — RF-101 (issue #4 part 4). States: `idle` /
 * `hovering` / `locked-in-range` / `rejected` (+ reason label).
 *
 * Subscribes to the targeting snapshot CHANGES only (event rate, never
 * frame rate); the frame path lives in `scene/TargetingSystem`. Definitive
 * Art Déco art (issue #20 part 2): token-styled ring + hairline cross ticks.
 *
 * Part 7: transient flashes on the typed tool events — invert phase
 * (RF-018, metallic click feedback) and resonance pulse (RF-019 success /
 * insufficient-stability rejection). Event-driven, never frame-driven.
 *
 * E09 part 4 (issue #10): a Watcher shriek lock (SPEC 03 §5 "Bloqueo") pins
 * a persistent `reticle--tool-locked` state with the `RUIDO` caption for the
 * whole 5 s — the reticle half of the mandatory dual feedback (the shriek
 * sting on the mechanics bus is the audio half; the FrequencySlots HUD
 * grays out too).
 */
export function Reticle() {
  // Updated only on snapshot CHANGE (subscribeTargeting fires on change).
  // Seeded lazily from the CURRENT runtime: updates are change-only, so a
  // state written before mount would otherwise never reach us (part 9 fix).
  const [snapshot, setSnapshot] = useState<TargetingSnapshot>(getTargetingSnapshot);
  // Reticle magnet mirror (issue #178 deliverable 4): blended offsets in
  // percent of viewport height from center (resting bias + magnet pull) and
  // the 0..1 magnet strength, updated only on CHANGE — matches the glide
  // computed in `scene/TargetingSystem`. The magnet is presentation-feel:
  // it never moves the aim ray.
  const [magnet, setMagnet] = useState<ReticleMagnetSnapshot>(getReticleMagnetSnapshot);
  // Transient flash signal; a timeout ref clears it without leaking timers.
  const [flash, setFlash] = useState<'invert' | 'discard' | 'pulse' | 'pulse-failed' | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Watcher shriek lock edges (`tool:locked` / `tool:unlocked`, SPEC 03 §3.2).
  const [toolLocked, setToolLocked] = useState(false);

  useEffect(() => {
    const offLock = gameEvents.on('tool:locked', () => setToolLocked(true));
    const offUnlock = gameEvents.on('tool:unlocked', () => setToolLocked(false));
    return () => {
      offLock();
      offUnlock();
    };
  }, []);

  useEffect(() => {
    const showFlash = (value: 'invert' | 'discard' | 'pulse' | 'pulse-failed') => {
      if (flashTimer.current !== null) clearTimeout(flashTimer.current);
      setFlash(value);
      flashTimer.current = setTimeout(() => setFlash(null), FLASH_MS);
    };
    const offInvert = gameEvents.on('tool:invert-toggled', () => showFlash('invert'));
    // RF-058: discarding a sample blinks the reticle like an inversion.
    const offDiscard = gameEvents.on('tool:sample-discarded', () => showFlash('discard'));
    const offPulse = gameEvents.on('pulse:released', () => showFlash('pulse'));
    const offRejected = gameEvents.on('pulse:rejected', () => showFlash('pulse-failed'));
    return () => {
      offInvert();
      offDiscard();
      offPulse();
      offRejected();
      if (flashTimer.current !== null) clearTimeout(flashTimer.current);
    };
  }, []);

  // Subscribe to snapshot CHANGES (event rate, never frame rate).
  useEffect(() => subscribeTargeting(setSnapshot), []);
  // Magnet snapshot CHANGES (only while the reticle glides — issue #178).
  useEffect(() => subscribeReticleMagnet(setMagnet), []);

  const { state, reason } = snapshot;
  const bandClass =
    state === 'idle'
      ? 'reticle--idle'
      : state === 'rejected'
        ? 'reticle--rejected'
        : 'reticle--engaged';
  const flashClass =
    flash === 'invert'
      ? 'reticle--invert'
      : flash === 'discard'
        ? 'reticle--discard'
        : flash === 'pulse'
        ? 'reticle--pulse'
        : flash === 'pulse-failed'
          ? 'reticle--pulse-failed'
          : '';

  // "Attracted" visual (issue #178 deliverable 4): active above the config
  // strength threshold — distinct from `reticle--engaged` (locked/valid).
  const magnetActive = magnet.strength > RETICLE_MAGNET_CONFIG.minStrength;

  return (
    <div
      className={`reticle ${bandClass} ${flashClass} ${toolLocked ? 'reticle--tool-locked' : ''} ${magnetActive ? 'reticle--magnet' : ''}`}
      // Resting bias + magnet pull, pre-blended by the scene: percents of the
      // viewport height from center → vh (positive = right / down).
      style={{ transform: `translate(${magnet.offsetXPercent}vh, ${magnet.offsetYPercent}vh)` }}
      aria-hidden
    >
      <span
        className="reticle__ring"
        style={state === 'idle' ? undefined : { borderColor: snapshot.bandColorHex ?? undefined }}
      />
      <span className="reticle__dot" />
      {toolLocked && <span className="reticle__reason reticle__reason--locked">{TOOL_HUD_LABELS.lockLabel}</span>}
      {state === 'rejected' && reason && (
        <span className="reticle__reason">{REJECTION_REASON_LABELS[reason] ?? reason}</span>
      )}
      {snapshot.hz !== null && (
        <span className="reticle__hz">
          {snapshot.hz} {RETICLE_HZ_CONFIG.unit}
        </span>
      )}
      {flash === 'pulse-failed' && (
        <span className="reticle__reason">
          {REJECTION_REASON_LABELS['insufficient-stability']}
        </span>
      )}
    </div>
  );
}
