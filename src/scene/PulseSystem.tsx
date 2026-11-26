import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { FREQUENCY_CONFIG } from '@/core/config';
import { gameEvents } from '@/core/events';
import { isActionHeld } from '@/core/input';
import { useHarmonyStore, useToolStore } from '@/core/store';
import { gameNowMs, getGameDelta } from '@/core/time';
import {
  advancePulseCooldown,
  advancePulseCharge,
  isPulseCooldownReady,
  startPulseCharge,
  type PulseCharge,
} from '@/core/systems/pulse';
import { playerRuntime } from '@/entities/playerRuntime';

/**
 * Frame-driven pulse mode — SPEC 03 §3.4 / RF-019 (issue #4 part 7).
 *
 * Hold the pulse action for 0.6 s (config) in pulse mode: a charge fills
 * (progress written to `toolStore.pulseCharge`, data-only) and on completion
 * the Stability cost (25) is paid through the pure `applyPulse`; success
 * emits the generic area event `pulse:released { origin, radius }` —
 * concrete effects (watcher stun E09, desync zones E05, fog E06) subscribe
 * to it later and are NOT implemented here. Insufficient Stability →
 * `pulse:rejected { reason: 'insufficient-stability' }`, no cost, no
 * cooldown.
 *
 * SPEC 03 §7 case 4: a pulse NEVER touches Diapasón slots — `applyPulse`
 * never sees slot state, so this is structural. Releasing mid-charge
 * cancels without cost. Internal recharge 2 s (config), injected time.
 *
 * Stability lives in the minimal `harmonyStore` slice (SPEC 02 §2.2);
 * paying the cost goes through `setStability`, which emits
 * `harmony:changed`. Zero React state — charge and cooldown live in refs.
 */
export function PulseSystem() {
  const chargeRef = useRef<PulseCharge | null>(null);
  const cooldownRef = useRef(0);
  const prevHeldRef = useRef(false);
  const holdTime = FREQUENCY_CONFIG.pulse.holdTime;

  useFrame(() => {
    const tool = useToolStore.getState();
    const held = isActionHeld('pulse');
    // Simulation delta (RF-137): 0 while paused/hidden, clamped to 0.1 s —
    // charge and recharge never advance outside of play.
    const delta = getGameDelta();

    // --- Recharge tick (always, game time) ------------------------------
    cooldownRef.current = advancePulseCooldown(cooldownRef.current, delta);
    const pressed = held && !prevHeldRef.current;
    prevHeldRef.current = held;

    // --- Charging: advance --------------------------------------------------
    const charge = chargeRef.current;
    if (charge) {
      const result = advancePulseCharge(
        charge,
        delta,
        {
          held: isActionHeld('pulse'),
          // RF-008 (issue #114): a lock engaging mid-charge cancels it
          // without cost or cooldown.
          locked: tool.isLocked(gameNowMs()),
        },
        holdTime,
      );
      chargeRef.current = result.charge;

      if (result.step.kind === 'charging') {
        // Data-only per-frame write (HUD progress reads it via selector).
        tool.updatePulseProgress(result.step.progress);
        return;
      }
      if (result.step.kind === 'completed') {
        if (completePulse()) {
          // Recharge only on a pulse that actually fired (a mid-charge
          // Stability drop rejects without cooldown).
          cooldownRef.current = FREQUENCY_CONFIG.pulse.internalCooldown;
        }
      }
      // Cancelled (released / shriek lock): no cost, no cooldown. The lock
      // gets explicit rejection feedback, same as injection (issue #114).
      if (result.step.kind === 'cancelled' && result.step.reason === 'locked-diapason') {
        gameEvents.emit('frequency:rejected', { nodeId: null, reason: 'locked-diapason' });
      }
      tool.cancelPulseCharge();
      return;
    }

    // --- Idle: try to start on press ----------------------------------------
    if (!pressed) return;
    // NOTE: no `mode` gate — SPEC 03 §3 binds Pulso directly to hold-R
    // (part 9 full-loop fix: `mode` is informational HUD/audio state).
    if (!isPulseCooldownReady(cooldownRef.current)) return;
    // RF-008 (issue #114): the shriek lock blocks the pulse too (GDD §7.1 /
    // SPEC 03 §3.2: every operation's first validation is "not locked").
    // No Stability cost, no cooldown — pure rejection feedback.
    if (tool.isLocked(gameNowMs())) {
      gameEvents.emit('frequency:rejected', { nodeId: null, reason: 'locked-diapason' });
      return;
    }
    // Insufficient Stability → immediate rejection feedback, no charge
    // (SPEC 03 §3.4 "si no, feedback de insuficiencia"). `applyPulse` is
    // re-run at completion as the authoritative gate.
    if (useHarmonyStore.getState().stability < FREQUENCY_CONFIG.pulse.cost) {
      gameEvents.emit('pulse:rejected', { reason: 'insufficient-stability' });
      return;
    }
    chargeRef.current = startPulseCharge();
    tool.startPulseCharge();
  });

  // Unmount safety: drop any in-flight charge.
  useEffect(() => () => {
    chargeRef.current = null;
    useToolStore.getState().cancelPulseCharge();
  }, []);

  return null;
}

/**
 * Pay the Stability cost and broadcast the area pulse. Slot state is never
 * read or written here (§7 case 4 is structural). The caller sets the
 * recharge only after this succeeds.
 */
function completePulse(): boolean {
  const tool = useToolStore.getState();
  const harmony = useHarmonyStore.getState();
  const result = tool.tryPulse(harmony.stability);

  if (!result.ok) {
    gameEvents.emit('pulse:rejected', { reason: result.reason });
    tool.cancelPulseCharge();
    return false;
  }

  harmony.setStability(result.stability, 'pulse');
  tool.cancelPulseCharge();
  gameEvents.emit('pulse:released', {
    origin: { ...playerRuntime.position },
    radius: FREQUENCY_CONFIG.pulse.radius,
  });
  return true;
}
