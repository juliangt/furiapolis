import { useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import { Vector3 } from 'three';
import {
  consumeInteractEdge,
  updateInteraction,
} from '@/core/systems/interaction';
import { isActionHeld } from '@/core/input';
import { getGameDelta } from '@/core/time';
import { playerRuntime } from '@/entities/playerRuntime';

/**
 * Frame-driven interaction prompt system (RF-007 / RF-102, SPEC 06 §4,
 * E07b phase 5) — the scene counterpart of `TargetingSystem`.
 *
 * Each frame: project the camera forward, feed the player XZ position, the
 * `interact` held poll, and the GAME delta (RF-137 — frozen in pause) into
 * `updateInteraction`, which selects the prompt candidate with hysteresis
 * and latches the single `E` press edge. Then consume the edge exactly
 * once: `consumeInteractEdge()` emits `interaction:activated` on the bus
 * only while a prompt is active, so interactables (CalibrationStation)
 * subscribe to the bus instead of polling input themselves — two
 * interactables can never both react to the same press.
 *
 * Candidates register themselves via
 * `registerInteractable`/`unregisterInteractable` (core runtime registry).
 * Zero React state — the prompt UI subscribes to snapshot CHANGES.
 */
export function InteractionSystem() {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  // Scratch forward direction (three.js interop mutation, per TargetingSystem).
  const forward = useMemo(() => new Vector3(), []);

  useFrame(() => {
    camera.getWorldDirection(forward);
    updateInteraction({
      playerX: playerRuntime.position.x,
      playerZ: playerRuntime.position.z,
      camForward: [forward.x, forward.y, forward.z],
      interactHeld: isActionHeld('interact'),
      gameDeltaS: getGameDelta(),
    });
    // Single owner: drain the edge every frame (no-op unless pressed with a
    // prompt active). The bus event is what entities react to.
    consumeInteractEdge();
  });

  return null;
}
