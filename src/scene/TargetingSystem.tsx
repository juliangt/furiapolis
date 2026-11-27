import { useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useRapier } from '@react-three/rapier';
import { Ray } from '@dimforge/rapier3d-compat';
import type { PerspectiveCamera } from 'three';
import { Matrix4, Vector3 } from 'three';
import {
  FREQUENCY_CONFIG,
  RETICLE_MAGNET_CONFIG,
  bandColor,
  SPECIAL_SAMPLE_COLOR,
  type Vec3,
} from '@/core/config';
import {
  aimOffsetRadToScreenPercent,
  applyAimPitchOffset,
  clampAimOffsetRad,
  effectiveRange,
  isInRange,
  pickBestTarget,
  resolveReticleState,
  updateReticleMagnetSnapshot,
  updateTargetingSnapshot,
  type TargetingNode,
} from '@/core/systems/targeting';
import {
  approachReticleOffset,
  blendReticleOffset,
  reticleMagnetStrength,
} from '@/core/systems/reticleMagnetMath';
import { projectToScreen } from './interactionMarkerMath';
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
import { playerRuntime } from '@/entities/playerRuntime';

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
 *
 * E07b phase 4 (RF-057): the interaction RANGE is measured from Kael's
 * capsule center (`playerRuntime.position`), not the camera, and a Rapier
 * raycast (same player-exclusion pattern as the CameraRig boom) rejects
 * candidates without line of sight — the pure system receives both via
 * injected parameters, keeping `core/systems/targeting` Rapier-free.
 *
 * Issue #178: the aim ray carries a small constant downward resting pitch
 * (mouse-disabled cameras sit at pitch 0 and read high). Deliverable 4
 * replaced the pointer-driven aim movement with a reticle MAGNET (modeled on
 * the #163 interaction magnet): when a node is picked, the DOM reticle
 * eases toward the node's projected screen position with an exponential
 * approach; strength smoothsteps to 0 outside the magnet radius, with no
 * target, off-screen or behind-camera nodes. Pure presentation-feel — the
 * magnet NEVER moves the aim ray. Zero React state — module runtime mutated
 * per frame.
 */

/** Current smoothed magnet offset (percent of viewport height from center). */
let magnetOffsetXPct = 0;
let magnetOffsetYPct = 0;
/** First-frame latch: snap to the blended target instead of gliding from 0. */
let magnetInitialized = false;

export function TargetingSystem() {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const viewport = useThree((state) => state.size);
  const { world } = useRapier();
  // Scratch aim direction (three.js interop mutation, per CameraRig).
  const aimDir = useMemo(() => new Vector3(), []);
  // Scratch offset ray (pure targeting math writes here, zero allocation).
  const offsetRay = useMemo<Vec3>(() => [0, 0, 0], []);
  // Scratch view-projection matrix for the magnet projection (per
  // InteractionMarkers).
  const viewProjection = useMemo(() => new Matrix4(), []);

  useFrame((_, delta) => {
    camera.getWorldDirection(aimDir);

    // Aim pitch offset (issue #178): a CONSTANT downward resting bias — the
    // pointer never moves it (deliverable 3's mouse-driven movement reverted).
    const aimOffsetRad = clampAimOffsetRad(
      FREQUENCY_CONFIG.aimOffset.defaultDownRad,
      FREQUENCY_CONFIG.aimOffset.maxRad,
    );
    applyAimPitchOffset([aimDir.x, aimDir.y, aimDir.z], aimOffsetRad, offsetRay);
    const restYPct = aimOffsetRadToScreenPercent(aimOffsetRad, (camera.fov * Math.PI) / 180);

    const camPos: [number, number, number] = [
      camera.position.x,
      camera.position.y,
      camera.position.z,
    ];
    const playerPos: [number, number, number] = [
      playerRuntime.position.x,
      playerRuntime.position.y,
      playerRuntime.position.z,
    ];

    // Line-of-sight predicate injected into the pure picker: a Rapier ray
    // from Kael's capsule center to the node, excluding the player's own
    // rigid body (same predicate pattern as the CameraRig boom raycast).
    const hasLineOfSight = (from: [number, number, number], to: [number, number, number]): boolean => {
      const dx = to[0] - from[0];
      const dy = to[1] - from[1];
      const dz = to[2] - from[2];
      const distance = Math.hypot(dx, dy, dz);
      if (distance === 0) return true;
      const ray = new Ray({ x: from[0], y: from[1], z: from[2] }, { x: dx / distance, y: dy / distance, z: dz / distance });
      const hit = world.castRay(ray, distance, true, undefined, undefined, undefined, undefined, (collider) => {
        const parent = collider.parent();
        return parent === null || parent.handle !== playerRuntime.rigidBodyHandle;
      });
      return hit === null;
    };

    const { pick, losBlocked } = pickBestTarget(
      frequencyNodeRegistry.values() as Iterable<TargetingNode>,
      camPos,
      offsetRay,
      FREQUENCY_CONFIG.absorb.aimToleranceDeg,
      { playerPos, hasLineOfSight },
    );

    // Reticle magnet (issue #178 deliverable 4): ease the DOM reticle toward
    // the picked node's projected screen position. Strength 0 whenever there
    // is no pick or the node projects off-screen / behind the camera; the
    // angular distance already computed for picking feeds the smoothstep.
    let targetXPct = 0;
    let targetYPct = restYPct;
    let strength = 0;
    if (pick) {
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const width = viewport.width;
      const height = viewport.height;
      const node = pick.node;
      const projected = projectToScreen(node.position[0], node.position[1], node.position[2], viewProjection.elements, width, height);
      if (projected.onScreen) {
        // Percents of the viewport HEIGHT from center (1:1 with the vh unit
        // the reticle translates by), positive = right / down.
        targetXPct = ((projected.screenX - width / 2) / height) * 100;
        targetYPct = ((projected.screenY - height / 2) / height) * 100;
        strength = reticleMagnetStrength(pick.angularDistance, RETICLE_MAGNET_CONFIG.snapRadiusRad);
      }
    }
    const blended = blendReticleOffset(0, restYPct, targetXPct, targetYPct, strength);
    if (!magnetInitialized) {
      magnetOffsetXPct = blended.offsetXPercent;
      magnetOffsetYPct = blended.offsetYPercent;
      magnetInitialized = true;
    } else {
      const approached = approachReticleOffset(
        magnetOffsetXPct,
        magnetOffsetYPct,
        blended.offsetXPercent,
        blended.offsetYPercent,
        RETICLE_MAGNET_CONFIG.approachRate,
        delta,
      );
      magnetOffsetXPct = approached.offsetXPercent;
      magnetOffsetYPct = approached.offsetYPercent;
    }
    updateReticleMagnetSnapshot(magnetOffsetXPct, magnetOffsetYPct, strength);

    if (!pick) {
      if (losBlocked) {
        // Something is in the cone but walled: rejected, not idle (RF-057).
        updateTargetingSnapshot(null, 'rejected', 'blocked', null, null);
      } else {
        updateTargetingSnapshot(null, 'idle', null, null, null);
      }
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
    // Issue #182: an active inject cast on this node also locks the reticle
    // (`locked-in-range`), mirroring the absorb channel.
    const channeling =
      (tool.capture.active && tool.capture.sourceId === node.id) ||
      (tool.injectCast.active && tool.injectCast.sourceId === node.id);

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
    // carried in the snapshot so the UI needs no entity imports. Band-less
    // nodes are SPECIAL samples (SPEC 03 §1.2 — nullifier emitter / 0 Hz-only
    // receiver) and tint the reticle WHITE.
    const bandColorHex = runtime.bands[0]
      ? bandColor(runtime.bands[0])
      : SPECIAL_SAMPLE_COLOR;
    // RF-007 Hz readout: only emitters carry a meaningful frequency.
    const hz = node.kind === 'emitter' ? runtime.hz : null;
    updateTargetingSnapshot(node.id, resolution.state, resolution.reason, bandColorHex, hz, node.kind);
  });

  return null;
}
