import { useCallback, useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { bandColor } from '@/core/config';
import { useSaveStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import { gameEvents } from '@/core/events';
import {
  getFrequencyNode,
  setReceiverBusy,
  setReceiverCurrentEffect,
} from '@/entities';
import { KinematicCarrier } from '@/entities/KinematicCarrier';
import { LEVEL_01_PIT_PLATFORMS } from './level-01.data';
import { useBalanceScaledParams } from '../balanceParams';

/**
 * PUZ-01-B — two rotating carrier platforms over the pit (SPEC 09 N1 beat ②,
 * E07 part 4, E07c part 5). Composed by `Level01.tsx`; all constants live in
 * `LEVEL_01_PIT_PLATFORMS` (level-01.data.ts).
 *
 * MIGRATION (E07c part 5): the motion IS the generic system now. Each
 * platform is a `KinematicCarrier` (axis x, ping-pong with dwell); this
 * component only owns the PUZZLE layer on top:
 *
 * - GATING: the carrier mounts with `active={false}` (parked at its rest
 *   extreme). Reading the receiver's runtime effect each frame, a correct
 *   phase (direction +1 after RF-013 negotiation) flips the gate open for
 *   good; a wrong phase arms the `wrongSpinS` window where the crank wheel
 *   visibly spins backwards while the carrier stays locked.
 * - CARRY/JUMP: handled entirely by the system (`offerCarrierRide` — same
 *   SPEC 13 §5 band the ad-hoc code implemented by hand; velocity inherits
 *   on jump, capped, via the shared controller path).
 * - RESET: on a death event with the puzzle unsolved, carriers REMOUNT (key
 *   bump) at their rest extremes with the gates closed and the receiver
 *   effects/busy cleared — same observable contract as the ad-hoc reset.
 * - PERSISTENCE: both carriers synchronized marks `PUZ-01-B` solved
 *   (`markPuzzleSolved`, RF-087); a solved puzzle restores both gates open
 *   and cycling from rest.
 *
 * The east receiver's effect table is written INVERTED (`direction: −1`), so
 * a normal MEDIA injection spins it backwards; the player must INVERT the
 * slot (Q) before injecting — teaching Invert early, ahead of Nivel 2.
 *
 * No per-frame React state: latch flips are one-shot (`synced` mirrors),
 * all motion happens inside the carriers / mutates refs in `useFrame`.
 */

interface PlatformDressingProps {
  size: readonly number[];
  synced: boolean;
  receiverId: string;
}

/** Deck dressing that rides INSIDE the carrier body (strips + pulse ring). */
function PlatformDressing({ size, synced, receiverId }: PlatformDressingProps) {
  const accent = bandColor('media');
  const ringRef = useRef<Group>(null);

  // Feedback ring: pulse while an injection is in flight (render-clock
  // ambient visual, same exclusion as the ad-hoc implementation).
  useFrame(() => {
    const ring = ringRef.current;
    if (!ring) return;
    const active = !!getFrequencyNode(receiverId)?.currentEffect;
    ring.visible = active;
    if (active) ring.scale.setScalar(1 + 0.18 * Math.sin(performance.now() * 0.008));
  });

  return (
    <group>
      {/* Carrier deck (KinematicCarrier's CuboidCollider comes from `size`). */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[size[0], size[1], size[2]]} />
        <meshStandardMaterial color="#4a5568" roughness={0.6} metalness={0.4} />
      </mesh>
      {/* Media-band accent strips on both X faces (mechanism reads as a MEDIA
          mechanism; band mechanisms keep band colors under schematic vision,
          same exclusion as FrequencyNode). */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (size[0] / 2 + 0.02), 0, 0]} rotation-y={side * Math.PI / 2}>
          <planeGeometry args={[size[2] * 0.8, 0.22]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={synced ? 0.5 : 1.1}
          />
        </mesh>
      ))}
      {/* Pulsing band ring: visible while an injection is in flight. */}
      <group
        ref={ringRef}
        visible={false}
        rotation-x={Math.PI / 2}
        position={[0, size[1] / 2 + 0.03, 0]}
      >
        <mesh>
          <torusGeometry args={[size[0] * 0.425, 0.05, 8, 32]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.4} />
        </mesh>
      </group>
    </group>
  );
}

export function RotatingPitPlatforms() {
  const { puzzleId, size, topY, speed, accel, dwellS, wrongSpinS, platforms } =
    LEVEL_01_PIT_PLATFORMS;
  // La Balanza scales (SPEC 05 §4.2, E08 part 5): platform speed ×
  // platform-cycle, dwell windows × timer-window. Neutral for level 1 until
  // level-02 exists (decision n shapes level n+1).
  const scales = useBalanceScaledParams(1);
  const scaledSpeed = speed * scales.carrierSpeed;
  const scaledDwellS = dwellS * scales.timedWindow;
  // One-shot latch mirrors (accent emissive + carrier gates) — flipped only
  // on sync/reset events, never per frame.
  const [syncedFlags, setSyncedFlags] = useState<boolean[]>(() =>
    platforms.map(() => false),
  );
  // Reset epoch: bumping the key remounts the carriers at their rest
  // extremes with fresh cycles (death reset of an unsolved puzzle).
  const [resetEpoch, setResetEpoch] = useState(0);
  const solvedRef = useRef(false);
  // World-space shuttle direction mirror per platform (for the crank wheels),
  // fed by the carriers' `onCycleTick` (cycle direction is origin→target).
  const worldDirRefs = useRef<number[]>(platforms.map((p) => p.initialDir));
  // Remaining wrong-direction spin window per platform (s).
  const wrongTRefs = useRef<number[]>(platforms.map(() => 0));
  // Carrier X mirror for the DEV telemetry bridge.
  const xRefs = useRef<number[]>(platforms.map((p) => p.restX));
  // Crank-wheel dressing groups (rotate about Z with the drive direction).
  const wheelRefs = useRef<Array<Group | null>>([]);

  // Ref mirror of the latch so the frame loop can read/write without stale
  // closures (state is only for the render).
  const syncedRef = useRef<boolean[]>(platforms.map(() => false));

  const pushSyncFlags = useCallback(() => setSyncedFlags([...syncedRef.current]), []);

  // Restore the persistent latch on mount: a solved PUZ-01-B comes back with
  // both carriers already synchronized and cycling (mirrored from rest).
  useEffect(() => {
    if (useSaveStore.getState().puzzlesSolved.includes(puzzleId)) {
      solvedRef.current = true;
      platforms.forEach((_, i) => {
        syncedRef.current[i] = true;
      });
      pushSyncFlags();
    }
  }, [puzzleId, platforms, pushSyncFlags]);

  // Death/respawn reset (issue: unsolved → gates closed, carriers remount at
  // rest, phases restore). The scene never unmounts on death, so the solved
  // latch in the save store decides whether state persists or resets.
  useEffect(() => {
    const resetUnsolved = () => {
      if (useSaveStore.getState().puzzlesSolved.includes(puzzleId)) return;
      solvedRef.current = false;
      platforms.forEach((p, i) => {
        syncedRef.current[i] = false;
        setReceiverCurrentEffect(p.receiverId, null);
        setReceiverBusy(p.receiverId, false);
      });
      setResetEpoch((epoch) => epoch + 1);
      pushSyncFlags();
    };
    const offFall = gameEvents.on('player:fell', resetUnsolved);
    const offDesync = gameEvents.on('harmony:desynced', resetUnsolved);
    return () => {
      offFall();
      offDesync();
    };
  }, [platforms, puzzleId, pushSyncFlags]);

  // Mirror refs reset AFTER the carriers remount (post-commit): between the
  // reset event and the commit the OLD (still-gated-open) carrier keeps
  // ticking and would otherwise leave a stale x/direction mirror.
  useEffect(() => {
    platforms.forEach((p, i) => {
      worldDirRefs.current[i] = p.initialDir;
      wrongTRefs.current[i] = 0;
      xRefs.current[i] = p.restX;
    });
  }, [platforms, resetEpoch]);

  useFrame(() => {
    // Simulation delta (RF-137): the wrong-spin windows freeze while paused
    // (carrier motion itself lives inside the carriers, on the same clock).
    const delta = getGameDelta();
    let bumped = false;
    platforms.forEach((platform, i) => {
      // --- Receiver read: latch sync / arm the wrong-direction window ------
      const node = getFrequencyNode(platform.receiverId);
      const effect = node?.currentEffect ?? null;
      if (effect && !syncedRef.current[i]) {
        const direction = effect.direction ?? 1;
        if (direction === 1) {
          // Correct phase: clutch engaged — this carrier ferries for good.
          syncedRef.current[i] = true;
          setReceiverCurrentEffect(platform.receiverId, null);
          setReceiverBusy(platform.receiverId, false);
          bumped = true;
          if (syncedRef.current.every(Boolean) && !solvedRef.current) {
            solvedRef.current = true;
            useSaveStore.getState().markPuzzleSolved(puzzleId);
            console.info(`[level-01] ${puzzleId}: platforms synchronized — pit crossable`);
          }
        } else if (wrongTRefs.current[i] <= 0) {
          // Wrong phase: wheel spins backwards, carrier stays locked; the
          // receiver returns to idle after the spin window so a corrected
          // (inverted) injection can follow.
          wrongTRefs.current[i] = wrongSpinS;
        }
      }
      if (wrongTRefs.current[i] > 0) {
        wrongTRefs.current[i] -= delta;
        if (wrongTRefs.current[i] <= 0) {
          wrongTRefs.current[i] = 0;
          setReceiverCurrentEffect(platform.receiverId, null);
          setReceiverBusy(platform.receiverId, false);
        }
      }
    });
    if (bumped) pushSyncFlags();

    // --- Crank wheels: spin with the drive (world direction mirrored from
    //     the carriers' cycle; wrong-spin window spins them the "wrong" way
    //     while the carrier stays parked — ad-hoc contract preserved). -------
    platforms.forEach((_platform, i) => {
      const wheel = wheelRefs.current[i];
      if (!wheel) return;
      const worldDir = worldDirRefs.current[i];
      const rate = syncedRef.current[i]
        ? scaledSpeed * worldDir * 2
        : wrongTRefs.current[i] > 0
          ? scaledSpeed * 2
          : 0;
      if (rate !== 0) wheel.rotation.z += delta * rate;
    });

    // Dev-only telemetry for headless verification: carrier X positions.
    if (import.meta.env.DEV) {
      const bridge = window as unknown as Record<string, unknown>;
      bridge.__pitPlatforms = platforms.map((p, i) => ({
        key: p.key,
        x: +xRefs.current[i].toFixed(3),
        dir: worldDirRefs.current[i],
        synced: syncedRef.current[i],
      }));
    }
  });

  // Crank-wheel visual radius (dressing only, not gameplay tuning).
  const halfWheel = 0.9;

  return (
    <>
      {platforms.map((platform, i) => {
        // Cycle geometry: the carrier rests at `restX` (its origin extreme)
        // and shuttles toward the opposite extreme per the initial direction.
        const centerY = topY - size[1] / 2;
        const originX = platform.restX;
        const targetX = platform.initialDir === 1 ? platform.maxX : platform.minX;
        return (
          <KinematicCarrier
            key={`${platform.key}-${resetEpoch}`}
            id={`carrier.n1.pit-${platform.key}`}
            axis="x"
            origin={[originX, centerY, platform.z]}
            target={[targetX, centerY, platform.z]}
            size={size}
            cruiseSpeed={scaledSpeed}
            accel={accel}
            dwellS={scaledDwellS}
            initialDirection={1}
            active={syncedFlags[i]}
            onCycleTick={(state) => {
              // Cycle direction 1 = toward `target`; convert to world +x/−x.
              worldDirRefs.current[i] = state.direction * Math.sign(targetX - originX || 1);
              xRefs.current[i] = state.position;
            }}
          >
            <PlatformDressing
              size={size}
              synced={syncedFlags[i]}
              receiverId={platform.receiverId}
            />
          </KinematicCarrier>
        );
      })}

      {/* Crank wheels: graybox drive visuals at each pit edge (rotate about Z,
          rolling along X with the drive direction). */}
      {platforms.map((platform, i) => (
        <group
          key={`wheel-${platform.key}-${resetEpoch}`}
          position={[platform.restX > 7 ? 11.3 : 3.7, -1.4, platform.z]}
        >
          <group
            ref={(g: Group | null) => {
              wheelRefs.current[i] = g;
            }}
          >
            <mesh rotation-x={Math.PI / 2} castShadow>
              <cylinderGeometry args={[halfWheel, halfWheel, 0.18, 10]} />
              <meshStandardMaterial color="#5a4632" roughness={0.7} metalness={0.5} />
            </mesh>
            {/* Spoke: makes the rotation direction legible. */}
            <mesh position={[0, 0.45, 0]}>
              <boxGeometry args={[0.12, 0.9, 0.2]} />
              <meshStandardMaterial
                color={bandColor('media')}
                emissive={bandColor('media')}
                emissiveIntensity={0.6}
              />
            </mesh>
          </group>
        </group>
      ))}
    </>
  );
}
