import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AUDIO_CONFIG, FREQUENCY_CONFIG } from '@/core/config';
import { gameEvents } from '@/core/events';
import { isActionHeld } from '@/core/input';
import { useToolStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import { advanceAbsorbChannel, startAbsorbChannel, type AbsorbChannel } from '@/core/systems/absorb';
import { classifyBand, createCapture, validateCapture } from '@/core/systems/frequency';
import {
  getPlayerControllerStatePin,
  setPlayerControllerState,
} from '@/entities/playerRuntime';
import { frequencyNodeRegistry, toFrequencyNodeDef } from '@/entities/frequencyNodeRuntime';
import { targetingRuntime } from '@/core/systems/targeting';
import type { FrequencyNodeRuntime } from '@/entities/frequencyNodeRuntime';

/**
 * Frame-driven absorb mode — SPEC 03 §3.1 / RF-010…RF-013 (issue #4 part 5).
 *
 * Mounted right after `TargetingSystem` so this frame callback runs after the
 * targeting snapshot is written: `targetingRuntime.targetId` is this frame's
 * validated aim winner. Hold-to-absorb: while the absorb action is held over
 * a valid active emitter, a 0.8 s channel fills the active slot. All three
 * normative cancellation paths cancel without cost:
 * 1. Button released mid-channel (§3.1 "Interrumpir ... cancela sin costo").
 * 2. Emitter stops mid-channel (§7 case 1: registry `active` flag — the same
 *    flag `__toggleEmitter` flips, so the path is observable in the sandbox).
 * 3. Death mid-channel (§7 case 5: the controller pin becomes `dead`; the
 *    capture is a disposable session — no commit, checkpoint slots survive).
 *
 * While channeling, the player controller is pinned to `channeling` (×0.4
 * speed, E02 deliverable); the pin is released on cancel/commit unless death
 * took ownership of it.
 *
 * Zero React state — the channel lives in a ref, progress is written to
 * `toolStore` per frame (data-only) and consumption happens at commit only.
 */
export function AbsorbSystem() {
  const channelRef = useRef<AbsorbChannel | null>(null);
  // Whether WE own the 'channeling' pin (death may overwrite it with 'dead';
  // in that case the respawn flow owns clearing it).
  const ownsPinRef = useRef(false);
  // Throttle accumulator for the audio channel tick (issue #4 part 8).
  const tickAccumulatorRef = useRef(0);
  const duration = FREQUENCY_CONFIG.absorb.channelDuration;
  const tickInterval = AUDIO_CONFIG.channelTick.intervalS;

  const releasePin = useMemo(
    () => () => {
      if (ownsPinRef.current && getPlayerControllerStatePin() === 'channeling') {
        setPlayerControllerState(null);
      }
      ownsPinRef.current = false;
    },
    [],
  );

  useFrame(() => {
    const tool = useToolStore.getState();
    const channel = channelRef.current;
    // Simulation delta (RF-137): 0 while paused/hidden, clamped to 0.1 s —
    // channeling progress never advances outside of play.
    const delta = getGameDelta();

    // --- Not channeling: try to start on hold -----------------------------
    if (!channel) {
      // Held-based start (not edge-based): the `readInput()` snapshot is
      // owned by the Player frame loop, so we poll held state directly
      // instead of consuming its pressed edges.
      if (!isActionHeld('absorb')) return;
      // NOTE: no `mode` gate — SPEC 03 §3 binds Absorber directly to LMB
      // (part 9 full-loop fix: `mode` is informational HUD/audio state).
      // Tool unlocked = the active slot exists and is not locked (SPEC 03 §2).
      const slot = tool.slots[tool.activeSlotIndex];
      if (!slot || slot.kind === 'locked') return;
      const targetId = targetingRuntime.targetId;
      if (!targetId || targetingRuntime.reason === 'out-of-range') return;
      const node = frequencyNodeRegistry.get(targetId) as FrequencyNodeRuntime | undefined;
      if (!node || node.kind !== 'emitter') return;
      const validation = validateCapture({ def: toFrequencyNodeDef(node), active: node.active });
      if (!validation.ok) return;

      channelRef.current = startAbsorbChannel(node.id);
      tickAccumulatorRef.current = 0;
      tool.startCapture(node.id);
      // SPEC 02 §2.3 `frequency:absorb-start { nodeId, hz, band }`.
      gameEvents.emit('frequency:absorb-start', {
        nodeId: node.id,
        hz: node.hz,
        band: classifyBand(node.hz) ?? 'media',
      });
      setPlayerControllerState('channeling');
      ownsPinRef.current = true;
      return;
    }

    // --- Channeling: re-validate every frame (§7 case 1) ------------------
    const node = frequencyNodeRegistry.get(channel.emitterId) as FrequencyNodeRuntime | undefined;
    const result = advanceAbsorbChannel(
      channel,
      delta,
      {
        held: isActionHeld('absorb'),
        emitterActive: !!node && node.active,
        sameTarget: targetingRuntime.targetId === channel.emitterId,
        dead: getPlayerControllerStatePin() === 'dead',
      },
      duration,
    );
    channelRef.current = result.channel;

    if (result.step.kind === 'channeling') {
      // Data-only per-frame write (progress ring reads it via selector).
      tool.updateCaptureProgress(result.step.progress);
      // Throttled audio tick: pitch rises with channel progress (part 8).
      tickAccumulatorRef.current += delta;
      if (tickAccumulatorRef.current >= tickInterval) {
        tickAccumulatorRef.current = 0;
        gameEvents.emit('tool:absorb-tick', {
          hz: node!.hz,
          band: classifyBand(node!.hz) ?? 'media',
          progress: result.step.progress,
        });
      }
      return;
    }

    if (result.step.kind === 'completed') {
      const capture = createCapture({
        def: toFrequencyNodeDef(node!),
        active: true,
      });
      tool.commitCaptureToActiveSlot(capture);
      // SPEC 02 §2.3 `frequency:absorbed { slot, hz, phase, band }`
      // (`sourceId` is an extra field kept for special emitter rules).
      const { sample } = capture;
      gameEvents.emit('frequency:absorbed', {
        slot: useToolStore.getState().activeSlotIndex,
        hz: sample.hz,
        phase: sample.phase,
        band: sample.band,
        sourceId: sample.sourceId,
      });
    } else {
      tool.cancelCapture();
    }
    releasePin();
  });

  // Unmount safety: never leave the controller pinned.
  useEffect(() => releasePin, [releasePin]);
  return null;
}
