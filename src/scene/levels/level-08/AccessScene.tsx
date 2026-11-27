import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import type { Object3D } from 'three';
import type { Vec3 } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useCheckpointStore, useFadeStore, useSaveStore, useSettingsStore } from '@/core/store';
import { BlenderAsset } from '@/assets-pipeline';
import { KinematicCarrier, SearchlightTurret, TriggerVolume } from '@/entities';
import { ClockSign } from '../ClockSign';
import {
  ACCESS_BOARD_TRIGGER_ID,
  ACCESS_ELEVATOR,
  ACCESS_PLAZA,
  ACCESS_RIDE_LATCH,
  LEVEL_08,
  LEVEL_08_TURRET_MOUNTS,
} from './level-08.data';

/**
 * N8 ACCESS SCENE (E17 part 1, issue #18) — the ceremonial lead-in that
 * flows into the E16 arena with no seam: the composed `landmark.obelisco`
 * portal on the Plaza de la Convergencia (40 m BELOW the arena in the same
 * scene), the ceremonial elevator as a one-way vertical KinematicCarrier
 * ride with the camera handed to the `obelisco-ride` player-follow mode,
 * and the `landmark.babel-dome` envelope looming around the arena above —
 * the ride rises through the cloud-sea fog and arrives flush at the entry
 * platform, where the hand-back happens behind a fade (the minimal
 * `fadeStore` mechanism the plan asked for).
 *
 * Ride flow (skip = save latch or dev boss-phase jump):
 *   boot black → fade in on the plaza → 2 s ceremonial dwell → carrier
 *   departs (+70 m through the fog, dome emerging) → arrival fade to black
 *   → camera back to orbit-player → latch + checkpoint re-anchor → fade in
 *   standing at the arena entry. The boarding trigger re-arms the ride
 *   after a plaza respawn (pre-latch, the deck is parked at the bottom).
 */

/** Boarding trigger on the plaza deck — (re)arms the ride after a respawn. */
const BOARD_TRIGGER_ID = ACCESS_BOARD_TRIGGER_ID;

// ---------------------------------------------------------------------------
// Backdrops
// ---------------------------------------------------------------------------

/** The Babel Dome envelope around the arena: platform ring + ceremonial
    entry stair only, platform top flush at 0.1 (under the arena's own
    solids). The dome SHELL + lantern are deferred to the arena art pass
    (plan parts 2–6): the full enclosure rendered as a giant translucent
    hull over the play space and read as a dark veil on the storm ambience.
    Backdrop only — walkability stays on the level floors (RF-131). */
function BabelDomeBackdrop() {
  return (
    <>
      <BlenderAsset
        asset="landmark.babel-dome"
        nodeName="PlatformRing"
        position={[0, -1.9, 0]}
        castShadow={false}
        receiveShadow={false}
      />
      <BlenderAsset
        asset="landmark.babel-dome"
        nodeName="EntryStair"
        position={[0, -1.9, 0]}
        castShadow={false}
        receiveShadow={false}
      />
    </>
  );
}

/** The Chronometric Obelisk: base solid proxy (12x12x8), and the crown
    spinning slowly about `CrownSpin` (the only animated node — the rest of
    the asset merges static). */
function ObeliscoPortal() {
  const crownRef = useRef<Record<string, Object3D> | null>(null);

  useFrame((_, delta) => {
    const spin = crownRef.current?.CrownSpin;
    if (spin) spin.rotation.y += delta * 0.15;
  });

  return (
    <>
      <BlenderAsset
        asset="landmark.obelisco"
        position={ACCESS_PLAZA.obeliscoPosition}
        mergeStaticExcept={['CrownSpin']}
        onNodesReady={(nodes) => {
          crownRef.current = nodes;
        }}
      />
      {/* Base solid: the only walk-into surface of the landmark (RF-131 —
          the mesh never collides; the proxy does). */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider
          args={[...ACCESS_PLAZA.obeliscoBaseHalfExtents]}
          position={[
            ACCESS_PLAZA.obeliscoPosition[0],
            ACCESS_PLAZA.obeliscoPosition[1] + 4,
            ACCESS_PLAZA.obeliscoPosition[2],
          ]}
        />
      </RigidBody>
      {/* Ten-Hour Clock face on the obelisk base (GDD §3, issue #134
          decision A): the Obelisco Cronométrico is the clock's physical
          axis, so its face reads the level's hora (N8 = the cycle's last
          hour) toward the plaza approach (-Z, elevator side). */}
      <ClockSign
        hour={LEVEL_08.clockHour}
        position={[0, ACCESS_PLAZA.obeliscoPosition[1] + 8.9, ACCESS_PLAZA.obeliscoPosition[2] - 6.6]}
        rotationY={Math.PI}
      />
    </>
  );
}

/** Plaza pedestal under a turret mount base: graybox cylinder, 1.5 m tall,
    rising from the plaza floor (-40) to the mount base (-38.5). Same
    Garrison04 stand-in pattern (the `enemy.searchlight-turret` asset sits
    on the pedestal top). */
function TurretPedestal({ position }: { position: readonly [number, number, number] }) {
  return (
    <mesh position={[position[0], position[1] - 0.75, position[2]]} castShadow receiveShadow>
      <cylinderGeometry args={[0.6, 0.7, 1.5, 12]} />
      <meshStandardMaterial color="#3a3f47" roughness={0.6} metalness={0.5} />
    </mesh>
  );
}

/** The two access turrets (issue #130 — SPEC 07 §3/§5: "2 en N8, acceso a
    la cúpula"): full LIVE `SearchlightTurret` mounts (sweep FSM, beam
    drain, absorbable motor with the RF-063 frozen latch) guarding the
    plaza approach between the elevator deck and the obelisk portal.
    Mounts/pedestals are level data (`LEVEL_08_TURRET_MOUNTS`); not
    Balanza-gated (the N8 decision happens after the access). */
function AccessTurrets() {
  return (
    <>
      {LEVEL_08_TURRET_MOUNTS.map((def) => (
        <group key={def.id}>
          <TurretPedestal position={def.position} />
          <SearchlightTurret id={def.id} def={def} />
        </group>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Ceremonial elevator
// ---------------------------------------------------------------------------

interface ElevatorProps {
  /** Deck center at the plaza stop (or the arena stop when parked-at-top). */
  origin: Vec3;
  /** Cycle gate — true only during the ride. */
  active: boolean;
  onArrived: () => void;
}

/** The ceremonial elevator: 4x4 deck on a vertical one-way carrier. Cage
    rails ride INSIDE the carrier body (prop.n1.funicular convention — child
    colliders attach to the kinematic body): three 1.4 m walls (sides +
    back, +Z away from the arrival side) so the rider cannot step off
    mid-flight; the -Z face stays open for the step onto the entry
    platform. */
function Elevator({ origin, active, onArrived }: ElevatorProps) {
  return (
    <KinematicCarrier
      id={ACCESS_ELEVATOR.id}
      axis="y"
      origin={origin}
      target={ACCESS_ELEVATOR.target}
      size={ACCESS_ELEVATOR.size}
      cruiseSpeed={ACCESS_ELEVATOR.cruiseSpeed}
      accel={ACCESS_ELEVATOR.accel}
      dwellS={ACCESS_ELEVATOR.dwellS}
      active={active}
      onArrive={(extreme) => {
        if (extreme === 'target') onArrived();
      }}
    >
      <CuboidCollider args={[2, 0.7, 0.1]} position={[0, 1.15, -1.95]} />
      <CuboidCollider args={[0.1, 0.7, 2]} position={[-1.95, 1.15, 0]} />
      <CuboidCollider args={[0.1, 0.7, 2]} position={[1.95, 1.15, 0]} />
      {/* Bronze rail dressing over the colliders. */}
      <mesh position={[0, 1.15, -1.95]}>
        <boxGeometry args={[4, 1.4, 0.12]} />
        <meshStandardMaterial color="#B08D3C" roughness={0.4} metalness={0.8} />
      </mesh>
      <mesh position={[-1.95, 1.15, 0]}>
        <boxGeometry args={[0.12, 1.4, 4]} />
        <meshStandardMaterial color="#B08D3C" roughness={0.4} metalness={0.8} />
      </mesh>
      <mesh position={[1.95, 1.15, 0]}>
        <boxGeometry args={[0.12, 1.4, 4]} />
        <meshStandardMaterial color="#B08D3C" roughness={0.4} metalness={0.8} />
      </mesh>
    </KinematicCarrier>
  );
}

// ---------------------------------------------------------------------------
// Ride conductor (mount-scoped side effects; no per-frame React state)
// ---------------------------------------------------------------------------

interface AccessRideProps {
  /** True → never conduct (save latch or dev jump; deck parked at top). */
  skip: boolean;
  /** Lifts the carrier gate in Level08 state (single flip, not per-frame). */
  onDepart: () => void;
}

function AccessRide({ skip, onDepart }: AccessRideProps) {
  const departRef = useRef(onDepart);

  useEffect(() => {
    departRef.current = onDepart;
  }, [onDepart]);

  useEffect(() => {
    if (skip) return;

    const startRide = () => {
      // Idempotency: the persisted latch (e.g. a respawn after the latch
      // landed mid-session) or an already-running ride never re-conducts.
      if (useSaveStore.getState().storyBeatsFired.includes(ACCESS_RIDE_LATCH)) return;
      useSettingsStore.getState().setCameraModeId('obelisco-ride');
      // Start covered, reveal the plaza, then a ceremonial dwell before the
      // car departs.
      useFadeStore.getState().cut(true);
      const timers: ReturnType<typeof setTimeout>[] = [
        setTimeout(() => useFadeStore.getState().fadeIn(1600), 350),
        setTimeout(() => departRef.current(), 2300),
      ];
      // Safety sweep: the conductor unmount cleans these too.
      rideTimers = timers;
    };

    // Boarding trigger: fires on mount-spawn (the player boots standing on
    // the deck) AND after a plaza respawn (pre-latch the deck is parked at
    // the bottom, so the ride self-heals instead of stranding the player).
    const onBoard = ({ id }: { id: string }) => {
      if (id === BOARD_TRIGGER_ID) startRide();
    };
    gameEvents.on('trigger:entered', onBoard);
    return () => {
      gameEvents.off('trigger:entered', onBoard);
      if (rideTimers !== null) {
        rideTimers.forEach(clearTimeout);
        rideTimers = null;
      }
    };
  }, [skip]);

  if (skip) return null;

  return (
    <>
      {/* Invisible boarding region over the parked deck (plaza stop). */}
      <TriggerVolume
        id={BOARD_TRIGGER_ID}
        position={[0, ACCESS_ELEVATOR.origin[1] + 1.6, ACCESS_ELEVATOR.origin[2]]}
        shape="box"
        size={[3.2, 3.2, 3.2]}
      />
    </>
  );
}

/** Ride-depart timers (module scope — cleared on unmount, no React state). */
let rideTimers: ReturnType<typeof setTimeout>[] | null = null;

/** Arrival: hand the camera back behind a fade, latch the save, re-anchor
    the respawn checkpoint at the arena entry, uncover. */
function handleArrival(onArrived: () => void): void {
  useFadeStore.getState().fadeOut(600);
  setTimeout(() => {
    useSettingsStore.getState().setCameraModeId('orbit-player');
    useSaveStore.getState().markStoryBeatFired(ACCESS_RIDE_LATCH);
    useCheckpointStore.getState().capture({
      levelId: LEVEL_08.id,
      stationId: 'st-n8-01',
      position: { x: 0, y: 0.1, z: 34 },
      yaw: 0,
    });
    useFadeStore.getState().fadeIn(900);
    onArrived();
  }, 700);
}

// ---------------------------------------------------------------------------
// Composition root
// ---------------------------------------------------------------------------

export function AccessScene({ skip, riding, onDepart, onArrived }: AccessRideProps & {
  riding: boolean;
  onArrived: () => void;
}) {
  return (
    <>
      <BabelDomeBackdrop />
      <ObeliscoPortal />
      <AccessTurrets />
      <Elevator
        // Skip path: the deck mounts parked at the TOP (flush step between
        // the shaft column and the entry platform, never moves).
        origin={skip ? ACCESS_ELEVATOR.target : ACCESS_ELEVATOR.origin}
        active={riding && !skip}
        onArrived={() => handleArrival(onArrived)}
      />
      <AccessRide skip={skip} onDepart={onDepart} />
    </>
  );
}
