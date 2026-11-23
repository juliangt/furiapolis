import { useCallback, useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import type { Group } from 'three';
import type { RapierRigidBody } from '@react-three/rapier';
import { bandColor } from '@/core/config';
import { useSaveStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import { gameEvents } from '@/core/events';
import {
  getFrequencyNode,
  pushPlatformCarry,
  setReceiverBusy,
  setReceiverCurrentEffect,
} from '@/entities';
import { playerRuntime } from '@/entities/playerRuntime';
import { LEVEL_01_PIT_PLATFORMS } from './level-01.data';

/**
 * PUZ-01-B — two rotating carrier platforms over the pit (SPEC 09 N1 beat ②,
 * E07 part 4). Composed by `Level01.tsx`; all constants live in
 * `LEVEL_01_PIT_PLATFORMS` (level-01.data.ts).
 *
 * MECHANISM DESIGN
 * - Each carrier is a `kinematicPosition` Rapier body shuttling along X,
 *   driven by a crank wheel whose ROTATION direction comes from the injected
 *   sample's effective `direction` (RF-013: phase −1 negates the tabled
 *   direction). Correct direction → clutch engaged: the carrier ferries;
 *   wrong direction → the wheel visibly spins the wrong way and the carrier
 *   stays locked (pulsing band ring gives live feedback while the effect is
 *   in flight).
 * - The east receiver's effect table is written INVERTED (`direction: −1`),
 *   so a normal MEDIA injection spins it backwards; the player must INVERT
 *   the slot (Q) before injecting — teaching Invert early, ahead of Nivel 2.
 * - RIDE QUALITY: the player is a kinematic character controller, so it does
 *   NOT inherit platform motion from friction. While the player stands on a
 *   moving carrier (grounded + AABB overlap), the platform pushes a per-frame
 *   carry delta (`pushPlatformCarry`) that the Player controller adds to its
 *   displacement — collision-safe, keeps snap-to-ground, no sliding off.
 * - SYNCHRONIZATION: cycles are mirrored and equal-width (4 m each), so when
 *   both run the carriers meet with a trivial run-jump gap at the inner ends
 *   every half cycle; unsynced they rest 7.5 m apart over `kv.n1.foso`.
 * - PERSISTENCE: engaging both receivers marks `PUZ-01-B` solved via
 *   `saveStore.markPuzzleSolved` (RF-087 family — survives death/respawn and
 *   sessions). On a death event (`player:fell` / `harmony:desynced`) an
 *   UNSOLVED puzzle resets fully: carriers return to their rest positions,
 *   shuttle phases restore, and receiver effects/busy clear (re-inject).
 *
 * No per-frame React state: latch flips are one-shot (`synced` array +
 * render bump), all motion mutates refs/three objects in `useFrame`.
 */

interface CarrierState {
  /** Current carrier center X. */
  x: number;
  /** Shuttle direction (+1 east, −1 west). */
  dir: 1 | -1;
  /** Remaining dwell time at an end. */
  dwell: number;
  /** Crank wheel angle (visual rotation, follows drive direction). */
  wheelAngle: number;
  /** Remaining wrong-direction spin window (s), 0 when none. */
  wrongT: number;
  /** Whether this carrier is latched as synchronized. */
  synced: boolean;
}

/** Seconds a wrong-direction (unsynced) injection keeps spinning before the receiver returns to idle. */
const WRONG_SPIN_S = 2.2;

export function RotatingPitPlatforms() {
  const { puzzleId, size, topY, speed, dwellS, platforms } = LEVEL_01_PIT_PLATFORMS;
  const bodyRefs = useRef<Array<RapierRigidBody | null>>([]);
  const groupRefs = useRef<Array<Group | null>>([]);
  const wheelRefs = useRef<Array<Group | null>>([]);
  const ringRefs = useRef<Array<Group | null>>([]);
  const carrierRefs = useRef<CarrierState[]>(
    platforms.map((p): CarrierState => ({
      x: p.restX,
      dir: p.initialDir,
      dwell: 0,
      wheelAngle: 0,
      wrongT: 0,
      synced: false,
    })),
  );
  const solvedRef = useRef(false);
  // One-shot latch mirror for visuals (accent emissive) — flipped only on
  // sync/reset events, never per frame.
  const [syncedFlags, setSyncedFlags] = useState<boolean[]>(() =>
    platforms.map(() => false),
  );
  const halfX = size[0] / 2;
  const halfZ = size[2] / 2;
  const pushSyncFlags = useCallback(
    () => setSyncedFlags(carrierRefs.current.map((c) => c.synced)),
    [],
  );

  // Restore the persistent latch on mount: a solved PUZ-01-B comes back with
  // both carriers already synchronized and cycling (mirrored from rest).
  useEffect(() => {
    if (useSaveStore.getState().puzzlesSolved.includes(puzzleId)) {
      solvedRef.current = true;
      carrierRefs.current.forEach((c) => {
        c.synced = true;
      });
      pushSyncFlags();
    }
  }, [puzzleId, pushSyncFlags]);

  // Death/respawn reset (issue: unsolved → initial angles/phases restored).
  // The scene never unmounts on death, so the solved latch in the save store
  // decides whether state persists or resets.
  useEffect(() => {
    const resetUnsolved = () => {
      if (useSaveStore.getState().puzzlesSolved.includes(puzzleId)) return;
      solvedRef.current = false;
      platforms.forEach((p, i) => {
        const carrier = carrierRefs.current[i];
        carrier.x = p.restX;
        carrier.dir = p.initialDir;
        carrier.dwell = 0;
        carrier.wheelAngle = 0;
        carrier.wrongT = 0;
        carrier.synced = false;
        setReceiverCurrentEffect(p.receiverId, null);
        setReceiverBusy(p.receiverId, false);
      });
      pushSyncFlags();
    };
    const offFall = gameEvents.on('player:fell', resetUnsolved);
    const offDesync = gameEvents.on('harmony:desynced', resetUnsolved);
    return () => {
      offFall();
      offDesync();
    };
  }, [platforms, puzzleId, pushSyncFlags]);

  useFrame(() => {
    // Simulation delta (RF-137): carrier motion, dwell and the wrong-spin
    // window freeze while paused/hidden. The ring pulse below stays on the
    // render clock (ambient visual).
    const delta = getGameDelta();
    let bumped = false;
    platforms.forEach((platform, i) => {
      const carrier = carrierRefs.current[i];
      const body = bodyRefs.current[i];
      if (!body) return;

      // --- Receiver read: latch sync / arm the wrong-direction window ----
      const node = getFrequencyNode(platform.receiverId);
      const effect = node?.currentEffect ?? null;
      if (effect && !carrier.synced) {
        const direction = effect.direction ?? 1;
        if (direction === 1) {
          // Correct phase: clutch engaged — this carrier ferries for good.
          carrier.synced = true;
          setReceiverCurrentEffect(platform.receiverId, null);
          setReceiverBusy(platform.receiverId, false);
          bumped = true;
          if (carrierRefs.current.every((c) => c.synced) && !solvedRef.current) {
            solvedRef.current = true;
            useSaveStore.getState().markPuzzleSolved(puzzleId);
            console.info(`[level-01] ${puzzleId}: platforms synchronized — pit crossable`);
          }
        } else {
          // Wrong phase: wheel spins backwards, carrier stays locked; the
          // receiver returns to idle after the spin window so a corrected
          // (inverted) injection can follow.
          if (carrier.wrongT <= 0) carrier.wrongT = WRONG_SPIN_S;
        }
      }
      if (carrier.wrongT > 0) {
        carrier.wrongT -= delta;
        if (carrier.wrongT <= 0) {
          carrier.wrongT = 0;
          setReceiverCurrentEffect(platform.receiverId, null);
          setReceiverBusy(platform.receiverId, false);
        }
      }

      // --- Drive: crank wheel spins when synced (or wrong-spin window) ---
      const driveDir = carrier.synced ? 1 : carrier.wrongT > 0 ? -1 : 0;
      const prevX = carrier.x;
      if (driveDir !== 0) {
        // Wheel rotation IS the platform motion: crank converts rotation to
        // the X shuttle (slow angular motion, mirrored cycles).
        carrier.wheelAngle += delta * speed * driveDir * (carrier.synced ? carrier.dir : -1) * 2;
        if (carrier.synced) {
          if (carrier.dwell > 0) {
            carrier.dwell -= delta;
          } else {
            carrier.x += speed * carrier.dir * delta;
            if (carrier.dir === 1 && carrier.x >= platform.maxX) {
              carrier.x = platform.maxX;
              carrier.dir = -1 as 1 | -1;
              carrier.dwell = dwellS;
            } else if (carrier.dir === -1 && carrier.x <= platform.minX) {
              carrier.x = platform.minX;
              carrier.dir = 1 as 1 | -1;
              carrier.dwell = dwellS;
            }
          }
        }
      }

      // --- Apply transforms + player carry --------------------------------
      const dx = carrier.x - prevX;
      body.setNextKinematicTranslation({ x: carrier.x, y: topY - size[1] / 2, z: platform.z });
      const group = groupRefs.current[i];
      if (group) group.position.x = carrier.x;
      const wheel = wheelRefs.current[i];
      if (wheel) wheel.rotation.z = carrier.wheelAngle;

      // Carry: a player overlapping the (moving) carrier deck rides it.
      // The grounded flag is NOT required — depenetration/snap can drop it
      // for a frame at carrier reversal, and a single missed frame lets the
      // player drop into the pit. A tight Y band above the deck top plus the
      // XZ overlap is the ride contract (a real jump off exceeds the band).
      if (dx !== 0) {
        const p = playerRuntime.position;
        const onBoard =
          p.y >= topY - 0.25 &&
          p.y <= topY + 1.2 &&
          Math.abs(p.x - carrier.x) <= halfX + 0.45 &&
          Math.abs(p.z - platform.z) <= halfZ + 0.35;
        if (onBoard) pushPlatformCarry({ x: dx, y: 0, z: 0 });
      }

      // --- Feedback ring: pulse while an effect is in flight --------------
      const ring = ringRefs.current[i];
      if (ring) {
        const active = !!node?.currentEffect;
        ring.visible = active;
        if (active) {
          const pulse = 1 + 0.18 * Math.sin(performance.now() * 0.008);
          ring.scale.setScalar(pulse);
        }
      }
    });
    if (bumped) pushSyncFlags();

    // Dev-only telemetry for headless verification: carrier X positions.
    if (import.meta.env.DEV) {
      const bridge = window as unknown as Record<string, unknown>;
      bridge.__pitPlatforms = carrierRefs.current.map((c, i) => ({
        key: platforms[i].key,
        x: +c.x.toFixed(3),
        dir: c.dir,
        synced: c.synced,
      }));
    }
  });

  const accent = bandColor('media');

  return (
    <>
      {platforms.map((platform, i) => {
        return (
          <RigidBody
            key={platform.key}
            ref={(body) => {
              bodyRefs.current[i] = body;
            }}
            type="kinematicPosition"
            position={[platform.restX, topY - size[1] / 2, platform.z]}
            colliders={false}
          >
            <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} />
            <group
              ref={(g: Group | null) => {
                groupRefs.current[i] = g;
              }}
            >
              {/* Carrier deck. */}
              <mesh castShadow receiveShadow>
                <boxGeometry args={size} />
                <meshStandardMaterial color="#4a5568" roughness={0.6} metalness={0.4} />
              </mesh>
              {/* Media-band accent strips on both X faces (mechanism reads as
                  a MEDIA mechanism; band mechanisms keep band colors under
                  schematic vision, same exclusion as FrequencyNode). */}
              {[-1, 1].map((side) => (
                <mesh key={side} position={[side * (size[0] / 2 + 0.02), 0, 0]} rotation-y={side * Math.PI / 2}>
                  <planeGeometry args={[size[2] * 0.8, 0.22]} />
                  <meshStandardMaterial
                    color={accent}
                    emissive={accent}
                    emissiveIntensity={syncedFlags[i] ? 0.5 : 1.1}
                  />
                </mesh>
              ))}
              {/* Pulsing band ring: visible while an injection is in flight. */}
              <group
                visible={false}
                ref={(g: Group | null) => {
                  ringRefs.current[i] = g;
                }}
                rotation-x={Math.PI / 2}
                position={[0, size[1] / 2 + 0.03, 0]}
              >
                <mesh>
                  <torusGeometry args={[halfX * 0.85, 0.05, 8, 32]} />
                  <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.4} />
                </mesh>
              </group>
            </group>
          </RigidBody>
        );
      })}

      {/* Crank wheels: graybox drive visuals at each pit edge (rotate about Z,
          rolling along X with the drive direction). */}
      {platforms.map((platform, i) => (
        <group
          key={`wheel-${platform.key}`}
          position={[platform.restX > 7 ? 11.3 : 3.7, -1.4, platform.z]}
        >
          <group
            ref={(g: Group | null) => {
              wheelRefs.current[i] = g;
            }}
          >
            <mesh rotation-x={Math.PI / 2} castShadow>
              <cylinderGeometry args={[0.9, 0.9, 0.18, 10]} />
              <meshStandardMaterial color="#5a4632" roughness={0.7} metalness={0.5} />
            </mesh>
            {/* Spoke: makes the rotation direction legible. */}
            <mesh position={[0, 0.45, 0]}>
              <boxGeometry args={[0.12, 0.9, 0.2]} />
              <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.6} />
            </mesh>
          </group>
        </group>
      ))}
    </>
  );
}
