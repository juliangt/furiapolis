import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider } from '@react-three/rapier';
import type { Group } from 'three';
import { BlenderAsset, type NamedNodeMap } from '@/assets-pipeline';
import type { Vec3 } from '@/core/config';
import { getGameDelta } from '@/core/time';
import { BaseActor } from './BaseActor';
import {
  getLightningRod,
  registerLightningRod,
  setLightningRodArmed,
  unregisterLightningRod,
} from './lightningRodRuntime';

/**
 * Lightning Rod (PROP-N8-04) — SPEC 07 §4, E15 part 3 (issue #16).
 *
 * The Swarm dissipator: a static 12 m spire that kills a Spark Swarm that
 * comes within 2 m of it (RF-064: the swarm "se descarga y desaparece").
 * The rod is a CONTACT TRAP, not a chased source (SPEC 07 §4): the player
 * ATTRACTS a hunting swarm across it (baiting while hunted) — the rod
 * never pulls on its own. Dissipation is measured horizontally from the
 * base (the swarm hovers ~1.2 m; the catch ring sits at 4 m).
 *
 * ARMED semantics (SPEC 07 §4: "pararrayos activo (alta frecuencia
 * activa)"): the rod only works while alta frequency flows through it.
 * Levels arm/disarm via `setLightningRodArmed` (puzzle wiring — PUZ-07-C
 * routes the swarm through armed rods); the dev sandbox toggles it via the
 * `__rod` bridge. An unarmed rod is inert furniture for the swarm.
 *
 * Feedback: the catch ring flares (scale pulse, refs only) for a moment
 * after the swarm entity records a dissipation into the runtime registry.
 * Frame rules: no React state; nodes mutated only (AGENTS.md rule 1).
 */

const FLASH_DURATION_S = 0.5;

export interface LightningRodProps {
  /** Unique id (runtime registry + dev bridges). */
  id: string;
  /** Base center, world space (asset origin sits on the ground). */
  position?: Vec3;
  /** Initial armed state (level data; runtime is the live source). */
  armed?: boolean;
}

export function LightningRod({ id, position = [0, 0, 0], armed = true }: LightningRodProps) {
  const nodesRef = useRef<NamedNodeMap | null>(null);
  /** Game-time accumulator for the flash clock (RF-137: freezes on pause). */
  const gameTimeRef = useRef(0);

  useEffect(() => {
    registerLightningRod(id, position, 4, armed);
    return () => unregisterLightningRod(id);
    // Mount-time registration only: position/armed are level data, never
    // mutated live (live arming goes through `setLightningRodArmed`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    const registry = (bridge.__rods ??= {}) as Record<string, unknown>;
    registry[id] = (nextArmed?: boolean) => {
      if (typeof nextArmed === 'boolean') setLightningRodArmed(id, nextArmed);
      const rod = getLightningRod(id);
      return rod ? { armed: rod.armed, position: rod.position, catchHeightM: rod.catchHeightM } : null;
    };
    return () => {
      delete registry[id];
    };
  }, [id]);

  useFrame(() => {
    gameTimeRef.current += getGameDelta();
    const rod = getLightningRod(id);
    const ring = nodesRef.current?.CatchRing as Group | undefined;
    if (!rod || !ring) return;
    const sinceFlashS =
      rod.lastDissipateAtS === null ? Infinity : gameTimeRef.current - rod.lastDissipateAtS;
    if (sinceFlashS <= FLASH_DURATION_S) {
      // Dissipation flare: quick swell + ring spin-up, decaying back.
      const k = 1 - sinceFlashS / FLASH_DURATION_S;
      const s = 1 + 0.35 * k * k;
      ring.scale.setScalar(s);
      ring.rotation.y += getGameDelta() * 18 * k;
    } else {
      ring.scale.setScalar(1);
    }
  });

  return (
    <BaseActor id={id} kind="prop" bodyType="fixed" position={position}>
      {/* Base collider only: the spire is thin enough to walk beside; the
          2 m plate + deck block (RF-131 proxy rule). */}
      <CuboidCollider args={[1, 0.5, 1]} position={[0, 0.5, 0]} />
      <BlenderAsset asset="prop.n8.lightning-rod" onNodesReady={(nodes) => (nodesRef.current = nodes)} />
    </BaseActor>
  );
}
