import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { FREQUENCY_CONFIG, type Band } from '@/core/config';
import { gameEvents } from '@/core/events';
import { isActionHeld } from '@/core/input';
import { useToolStore } from '@/core/store';
import { gameNowMs, getGameDelta } from '@/core/time';
import {
  advanceCooldown,
  advanceInjectCast,
  isCooldownReady,
  startInjectCast,
  type InjectCast,
} from '@/core/systems/inject';
import { effectForBand, validateInject, type ReceptorEffect } from '@/core/systems/frequency';
import {
  frequencyNodeRegistry,
  setReceiverBusy,
  setReceiverCurrentEffect,
  toFrequencyNodeDef,
} from '@/entities/frequencyNodeRuntime';
import { targetingRuntime } from '@/core/systems/targeting';
import type { FrequencyNodeRuntime } from '@/entities/frequencyNodeRuntime';

/**
 * Frame-driven inject mode — SPEC 03 §3.2 / RF-014…RF-016 (issue #4 part 6).
 *
 * Mounted after `TargetingSystem` (and `AbsorbSystem`) so this callback runs
 * after the targeting snapshot is written. Flow: inject button pressed with
 * a receiver target → `validateInject` (pure, BEFORE any cast/effect — a
 * rejection can therefore never touch a receiver, §7 case 2) → 0.3 s cast
 * (config) → on completion the receiver's per-band effect is applied via
 * `setReceiverCurrentEffect` and `frequency:injected` is emitted (§7 case
 * 6: `effectForBand` picks the effect from the multi-band table).
 *
 * Cooldown: 0.5 s between injections (config), injected-time based (dt
 * accumulation). Slots persist — inject consumes nothing. Cast cancellations
 * (release / target lost / receiver turned busy mid-cast) incur no cooldown.
 *
 * Zero React state — cast and cooldown live in refs.
 */
export function InjectSystem() {
  const castRef = useRef<InjectCast | null>(null);
  const cooldownRef = useRef(0);
  // Pressed-edge detection: the input snapshot's owner polls `held` directly.
  const prevHeldRef = useRef(false);
  const castTime = FREQUENCY_CONFIG.inject.castTime;

  const finishWithEffect = useMemo(
    () => (
      node: FrequencyNodeRuntime,
      slotBand: Band | null,
      slotHz: number,
      phase: 1 | -1,
    ) => {
      // §7 case 6: multi-band receivers accept any listed band;
      // `effectForBand` picks the per-band effect (empty when untabled).
      // Special samples (`null` band — the 0 Hz brake, RF-017) carry no
      // tabled effect: 0 Hz consumers react to the injected event.
      const tabled = effectForBand(toFrequencyNodeDef(node), slotBand) ?? {};
      // RF-013: an inverted sample (phase -1) delivers the documented
      // inverse effect — negating `direction` flips the mechanism's sense
      // (rise→descend, attract→repel); receivers map `direction` to their
      // behavior, the Diapasón only delivers the sample with its phase.
      const effect: Partial<ReceptorEffect> =
        phase === -1
          ? { ...tabled, direction: ((tabled.direction ?? 1) * -1) as 1 | -1 }
          : tabled;
      setReceiverCurrentEffectAndBusy(node.id, effect);
      // SPEC 02 §2.3 `frequency:injected { nodeId, hz, phase, band, accepted }`.
      gameEvents.emit('frequency:injected', {
        nodeId: node.id,
        hz: slotHz,
        phase,
        band: slotBand,
        accepted: true,
        effect,
      });
    },
    [],
  );

  useFrame(() => {
    const tool = useToolStore.getState();
    const held = isActionHeld('inject');
    // Simulation delta (RF-137): 0 while paused/hidden, clamped to 0.1 s.
    const delta = getGameDelta();

    // --- Cooldown tick (always, game time) ---------------------------------
    cooldownRef.current = advanceCooldown(cooldownRef.current, delta);
    // Edge bookkeeping runs every frame, even while casting, so a stale
    // press edge can never re-trigger right after a cast ends.
    const pressed = held && !prevHeldRef.current;
    prevHeldRef.current = held;

    // --- Casting: advance and re-validate ----------------------------------
    const cast = castRef.current;
    if (cast) {
      const node = frequencyNodeRegistry.get(cast.receiverId) as FrequencyNodeRuntime | undefined;
      const result = advanceInjectCast(
        cast,
        delta,
        {
          sameTarget: targetingRuntime.targetId === cast.receiverId,
          busy: !!node && node.busy,
        },
        castTime,
      );
      castRef.current = result.cast;

      if (result.step.kind === 'casting') {
        // Issue #182: expose cast progress so the reticle lock, HUD ring
        // and any subscriber can render feedback during the 0.3 s cast.
        useToolStore.getState().updateInjectCastProgress(result.step.progress);
        return;
      }

      // Cast finished (completed or cancelled): clear the feedback state.
      useToolStore.getState().clearInjectCast();

      if (result.step.kind === 'completed') {
        // §7 case 2: re-run the pure validator BEFORE any effect call. Its
        // check order guarantees a busy receiver rejects here, so a running
        // animation is never touched.
        const slot = tool.slots[tool.activeSlotIndex];
        const validation = node
          ? validateInject({ def: toFrequencyNodeDef(node), busy: node.busy }, slot, true)
          : { ok: false as const, reason: 'not-receptor' as const };
        if (!validation.ok || node === undefined || slot.kind !== 'filled') {
          gameEvents.emit('frequency:rejected', {
            nodeId: cast.receiverId,
            reason: validation.ok ? 'empty-slot' : validation.reason,
          });
          return;
        }
        finishWithEffect(node, slot.sample.band, slot.sample.hz, slot.sample.phase);
        // Cooldown only on success (§3.2: rejection → no full cooldown).
        cooldownRef.current = FREQUENCY_CONFIG.inject.cooldown;
        return;
      }

      // Cancelled mid-cast: no cost, no cooldown (§3.2 "sin consumo ni
      // cooldown completo"). Cancellations are not validation rejections —
      // the reticle already reflects the current targeting state.
      return;
    }

    // --- Idle: try to start on press ---------------------------------------
    if (!pressed) return;
    // NOTE: no `mode` gate — SPEC 03 §3 binds Injectar directly to RMB
    // (part 9 full-loop fix: `mode` is informational HUD/audio state).
    if (!isCooldownReady(cooldownRef.current)) return;
    // Diapasón lock check BEFORE validation ordering extras (§3.2 ④).
    // Game-time domain (RF-137): `lockedAt` freezes while paused.
    if (tool.isLocked(gameNowMs())) {
      gameEvents.emit('frequency:rejected', { nodeId: targetingRuntime.targetId, reason: 'locked-diapason' });
      return;
    }
    const targetId = targetingRuntime.targetId;
    if (!targetId || targetingRuntime.reason === 'out-of-range') {
      gameEvents.emit('frequency:rejected', {
        nodeId: targetId,
        reason: 'out-of-range',
      });
      return;
    }
    const node = frequencyNodeRegistry.get(targetId) as FrequencyNodeRuntime | undefined;
    if (!node) return;
    // Pure validator (SPEC 03 §3.2 order): ① target type → ② in range →
    // ③ active slot filled → ④ band ∈ bandsAccepted. Runs BEFORE the cast
    // and before ANY effect access, so a busy receiver's animation is never
    // touched (§7 case 2).
    const validation = validateInject(
      { def: toFrequencyNodeDef(node), busy: node.busy },
      tool.slots[tool.activeSlotIndex],
      true,
    );
    if (!validation.ok) {
      // Informative rejection: reticle already shows the reason (part 4);
      // the event feeds audio/UI/hooks. Slots untouched, no cooldown.
      gameEvents.emit('frequency:rejected', { nodeId: node.id, reason: validation.reason });
      return;
    }
    castRef.current = startInjectCast(node.id);
    // Issue #182: the cast commits on press — emit the start event and
    // publish the in-flight state immediately so reticle lock, HUD progress
    // and Kael's `inject` clip respond on the same frame as the click.
    useToolStore.getState().beginInjectCast(node.id);
    gameEvents.emit('frequency:inject-start', { nodeId: node.id });
  });

  // Unmount safety: drop any in-flight cast and its feedback state.
  useEffect(() => () => {
    castRef.current = null;
    useToolStore.getState().clearInjectCast();
  }, []);

  return null;
}

/**
 * Apply the accepted effect: mark the receiver busy (inject animation in
 * flight, §7 case 2 rejects further injections with `busy`) and set its
 * current effect, which scene placeholder actors animate. Order matters:
 * busy first so no other system can slip an injection in between.
 */
function setReceiverCurrentEffectAndBusy(
  id: string,
  effect: Partial<ReceptorEffect>,
): void {
  setReceiverBusy(id, true);
  setReceiverCurrentEffect(id, effect);
}
