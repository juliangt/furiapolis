import { useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import { Vector3 } from 'three';
import { FREQUENCY_CONFIG, bandColor } from '@/core/config';
import {
  effectiveRange,
  isInRange,
  pickBestTarget,
  resolveReticleState,
  updateTargetingSnapshot,
  type TargetingNode,
} from '@/core/systems/targeting';
import {
  validateCapture,
  validateInject,
  type SlotState,
  type ValidationResult,
} from '@/core/systems/frequency';
import { useToolStore } from '@/core/store';
import { gameNowMs } from '@/core/time';
import { frequencyNodeRegistry, toFrequencyNodeDef } from '@/entities/frequencyNodeRuntime';
import type { FrequencyNodeRuntime } from '@/entities/frequencyNodeRuntime';

/**
 * Frame-driven frequency targeting — SPEC 03 §4 / RF-101 (issue #4 part 4).
 *
 * Each frame: build the aim ray from the camera center, rank registered
 * frequency nodes by angular distance to the reticle center (§7 case 3:
 * smallest wins), validate the winner against the active tool mode rules,
 * and write the result into the module-level `targetingRuntime` snapshot.
 * Zero React state — the reticle UI subscribes to snapshot CHANGES (event
 * rate, not frame rate).
 *
 * Validation reuses the pure system (`validateCapture` / `validateInject`),
 * so reticle rejection reasons can never contradict the action system
 * (Part 5). The registry Map is iterated in place (no per-tick array).
 */
export function TargetingSystem() {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  // Scratch aim direction (three.js interop mutation, per CameraRig).
  const aimDir = useMemo(() => new Vector3(), []);

  useFrame(() => {
    camera.getWorldDirection(aimDir);
    const camPos: [number, number, number] = [
      camera.position.x,
      camera.position.y,
      camera.position.z,
    ];
    const aim: [number, number, number] = [aimDir.x, aimDir.y, aimDir.z];

    const pick = pickBestTarget(
      frequencyNodeRegistry.values() as Iterable<TargetingNode>,
      camPos,
      aim,
      FREQUENCY_CONFIG.absorb.aimToleranceDeg,
    );
    if (!pick) {
      updateTargetingSnapshot(null, 'idle', null, null);
      return;
    }

    const { node, distanceM } = pick;
    const tool = useToolStore.getState();
    // Registry entries are FrequencyNodeRuntimes; the structural narrowing
    // is safe (the registry only holds runtimes).
    const runtime = node as FrequencyNodeRuntime;
    // Declarative def snapshot for the pure system (role derived from kind).
    const def = toFrequencyNodeDef(runtime);
    const inRange = isInRange(distanceM, effectiveRange(node));
    const channeling = tool.capture.active && tool.capture.sourceId === node.id;

    // Reticle validation follows the TARGET KIND, not the tool mode: SPEC 03
    // §3 binds the four operations directly to their inputs (LMB/RMB/Q/R),
    // so a receiver must show inject rules and an emitter absorb rules no
    // matter which mode label is active (part 9 full-loop fix).
    let validation: ValidationResult;
    if (node.kind === 'receiver') {
      const slot: SlotState = tool.slots[tool.activeSlotIndex];
      validation = validateInject({ def, busy: node.busy }, slot, inRange);
      // SPEC 03 §3.2 ④: the Diapasón lock rejects AFTER the other checks.
      if (validation.ok && tool.isLocked(gameNowMs())) {
        validation = { ok: false, reason: 'locked-diapason' };
      }
    } else {
      // Absorb rules (SPEC 03 §3.1) — range first, then emitter rules.
      validation = !inRange
        ? { ok: false, reason: 'out-of-range' }
        : validateCapture({ def, active: node.active });
    }

    const resolution = resolveReticleState({ hasTarget: true, inRange, validation, channeling });
    // Primary band color for the reticle tint (SPEC 03 §4 band outline);
    // carried in the snapshot so the UI needs no entity imports.
    const bandColorHex = bandColor(runtime.bands[0] ?? 'baja');
    updateTargetingSnapshot(node.id, resolution.state, resolution.reason, bandColorHex);
  });

  return null;
}
