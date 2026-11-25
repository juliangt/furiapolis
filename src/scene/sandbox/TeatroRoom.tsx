import { useEffect, useRef, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import type { MeshStandardMaterial } from 'three';
import { BlenderAsset } from '@/assets-pipeline/BlenderAsset';
import { RESONATOR_CONFIG, SPAWN_CONFIG, WORLD_PALETTE, type Band, type Vec3 } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useSaveStore, useSettingsStore } from '@/core/store';
import { Player, Resonator, FrequencyNode, playerRuntime, requestTeleport, startResonatorEcho, setReceiverCurrentEffect } from '@/entities';
import { DualGateConductor } from '@/scene/DualGateConductor';
import { ResonanceChainConductor } from '@/scene/ResonanceChainConductor';
import { ResonanceConduits } from '@/scene/ResonanceConduits';
import { MovingPlatform } from '@/scene/MovingPlatform';

/**
 * Teatro Colón validation room (E14 part 3, issue #15) — `?scene=teatro`.
 *
 * Composes the part's three pieces around the Part 1/2 chain:
 * - RESONATORS ×3 in chain order (baja → media → alta) driving the
 *   `PUZ-06-A` conductor, now wearing the `prop.n6.resonator` housing
 *   (part 1's placeholder floor stays as the Vision-readable echo halo).
 * - CONDUITS between the resonators (`ResonanceConduits`): the order hint —
 *   dark run that lights segment by segment with `chain:progress`, opens on
 *   `chain:success`, collapses on `chain:failed`.
 * - MOBILE BOXES ×3 (`MovingPlatform` vertical variants, `prop.n6.box-seat`
 *   riding inside): 3 heights, DESYNCED cycles (staggered dwell/direction/
 *   speed — the offsets are the puzzle timing), each frequency-governed by
 *   its own receiver (RF-016, PUZ-05-C convention: an injected effect at
 *   scale 0 parks the box for boarding).
 * - ROTATING STAGE (`MovingPlatform` rotor mode = KinematicCarrier rigid
 *   orbit disc — the E07c ANGULAR CARRY: riders get ω×r delta + tangent
 *   velocity + yaw delta), dressed with the `prop.n6.stage-rig` gear train,
 *   CHAINED TO THE ACOUSTIC DOOR: `active` only once `PUZ-06-A` is solved
 *   (latched from the save — documented choice per the plan's "gated by a
 *   sub-puzzle or chained to the door").
 *
 * - DUAL GATE `PUZ-06-C` (part 4): two receivers (media + alta) share ONE
 *   acceptance window — `DualGateConductor` + `DualAcousticGate` door on the
 *   west wall. The skill check for slot switching: inject one band, switch
 *   slot, inject the other BEFORE the window closes. Near-miss feedback
 *   names the late/missing band (diegetic sting + door flash).
 *
 * Dev bridges: `__startEcho(id)` drives the chain without aiming,
 * `__chainEvents()` dumps the recorded chain events, `__gateInject(band)`
 * drives a gate receiver's injection without aiming, `__gateState()` /
 * `__gateEvents()` dump the dual-gate latch + event log, `__teatro()`
 * returns the conduit + gate state, `__teleport(x, z)` for coarse
 * navigation.
 */
const SPAWN: Vec3 = [0, SPAWN_CONFIG.capsuleHeight / 2 + 0.1, 2];

/** Chain fixture — same ids/shape as the FrequencyScene PUZ-06-A fixture. */
const CHAIN_ID = 'PUZ-06-A';
const CHAIN_ORDER = ['res.n6.baja', 'res.n6.media', 'res.n6.alta'] as const;
const RESONATOR_POINTS: Vec3[] = [
  [-8, 1.6, -8],
  [0, 1.6, -13],
  [8, 1.6, -8],
];

/** Desynced vertical box cycles (plain data; 3 alturas, staggered phases). */
const BOX_PLATFORMS = [
  {
    id: 'carrier.n6.box1',
    governance: 'rx.n6.box1',
    origin: [16, 0.65, -4] as Vec3,
    target: [16, 4.65, -4] as Vec3,
    cruiseSpeed: 1.2,
    dwellS: 1.6,
    initialDirection: 1 as const,
  },
  {
    id: 'carrier.n6.box2',
    governance: 'rx.n6.box2',
    origin: [22, 0.65, 1] as Vec3,
    target: [22, 5.65, 1] as Vec3,
    cruiseSpeed: 1.0,
    dwellS: 2.4,
    initialDirection: -1 as const,
  },
  {
    id: 'carrier.n6.box3',
    governance: 'rx.n6.box3',
    origin: [28, 0.65, -4] as Vec3,
    target: [28, 6.65, -4] as Vec3,
    cruiseSpeed: 1.4,
    dwellS: 0.8,
    initialDirection: 1 as const,
  },
];

const STAGE_CENTER: Vec3 = [0, 0.4, 8];
const STAGE_ANGULAR_SPEED = 0.45;

/**
 * Dual-gate fixture (part 4, `PUZ-06-C`): media + alta into two receivers
 * sharing one acceptance window (5 s base, Balanza-scaled by the
 * conductor). Order is FREE — either band may land first.
 */
const GATE_ID = 'PUZ-06-C';
const GATE_RECEIVERS = [
  { id: 'rx.n6.gate.media', band: 'media' as const, position: [-14, 1.2, -8] as Vec3 },
  { id: 'rx.n6.gate.alta', band: 'alta' as const, position: [-14, 1.2, 2] as Vec3 },
];
const GATE_DOOR_X = -20.2;
/** Band trim colors on the door (media teal / alta gold — palette accents). */
const GATE_TRIM: Record<'media' | 'alta', string> = {
  media: '#45C8D8',
  alta: WORLD_PALETTE.accentGold,
};

const COLOR_GROUND = '#1c2135';

/**
 * Dual-band acoustic gate door (part 4, mirrors part 2's
 * `AcousticDoorPlaceholder` pattern): a kinematic slab blocking the west
 * wall alcove that RISES on `gate:dual-success` and FLASHES on
 * `gate:dual-failed`. Two band trims (media teal / alta gold) glow while
 * their credit is alive in the shared window — the diegetic "which band is
 * in / which is missing" read. Latched open from the save on mount
 * (RF-087); no per-frame React state (rule 1).
 */
function DualAcousticGate({ gateId }: { gateId: string }) {
  const bodyRef = useRef<RapierRigidBody>(null);
  const slabMaterialRef = useRef<MeshStandardMaterial>(null);
  const trimRefs = useRef<Record<'media' | 'alta', MeshStandardMaterial | null>>({ media: null, alta: null });
  const openRef = useRef(false);
  const flashRemainingRef = useRef(0);
  const litRef = useRef<Record<'media' | 'alta', boolean>>({ media: false, alta: false });

  useEffect(() => {
    // RF-087 restore: a solved gate starts with the door already open.
    if (useSaveStore.getState().puzzlesSolved.includes(gateId)) openRef.current = true;
    const offs = [
      gameEvents.on('gate:dual-progress', ({ gateId: id, band }) => {
        if (id === gateId && (band === 'media' || band === 'alta')) litRef.current[band] = true;
      }),
      gameEvents.on('gate:dual-failed', ({ gateId: id }) => {
        if (id !== gateId || openRef.current) return;
        flashRemainingRef.current = 0.9;
        litRef.current.media = false;
        litRef.current.alta = false;
      }),
      gameEvents.on('gate:dual-success', ({ gateId: id }) => {
        if (id === gateId) {
          openRef.current = true;
          litRef.current.media = false;
          litRef.current.alta = false;
        }
      }),
    ];
    return () => {
      for (const off of offs) off();
    };
  }, [gateId]);

  const baseX = GATE_DOOR_X;
  useFrame((_, delta) => {
    const body = bodyRef.current;
    if (body) {
      const targetX = openRef.current ? baseX + 2.6 : baseX;
      const x = body.translation().x + (targetX - body.translation().x) * Math.min(1, delta * 3);
      body.setNextKinematicTranslation({ x, y: 1.4, z: -3 });
    }
    const slab = slabMaterialRef.current;
    if (slab) {
      if (flashRemainingRef.current > 0) {
        flashRemainingRef.current = Math.max(0, flashRemainingRef.current - delta);
        slab.emissive.set('#C84B5A');
        slab.emissiveIntensity = 2.2 * (flashRemainingRef.current / 0.9);
      } else {
        slab.emissive.set('#45C8D8');
        slab.emissiveIntensity = openRef.current ? 0.8 : 0.35;
      }
    }
    for (const band of ['media', 'alta'] as const) {
      const trim = trimRefs.current[band];
      if (trim) {
        trim.emissiveIntensity += ((litRef.current[band] ? 2.2 : 0.15) - trim.emissiveIntensity) * Math.min(1, delta * 6);
      }
    }
  });

  return (
    <RigidBody ref={bodyRef} type="kinematicPosition" colliders={false} position={[baseX, 1.4, -3]}>
      <CuboidCollider args={[0.15, 1.4, 1.6]} />
      <mesh castShadow rotation-y={Math.PI / 2}>
        <boxGeometry args={[3.2, 2.8, 0.3]} />
        <meshStandardMaterial
          ref={slabMaterialRef}
          color="#3d4a70"
          emissive="#45C8D8"
          emissiveIntensity={0.35}
          roughness={0.5}
          metalness={0.3}
        />
      </mesh>
      {/* Band trims: vertical stripes per required band (credit glow). */}
      {(['media', 'alta'] as const).map((band, index) => (
        <mesh key={band} position={[0.17, 0, index === 0 ? -0.9 : 0.9]} rotation-y={Math.PI / 2}>
          <boxGeometry args={[0.32, 2.4, 0.08]} />
          <meshStandardMaterial
            ref={(material) => {
              trimRefs.current[band] = material;
            }}
            color={GATE_TRIM[band]}
            emissive={GATE_TRIM[band]}
            emissiveIntensity={0.15}
          />
        </mesh>
      ))}
    </RigidBody>
  );
}

/**
 * Dev-only conduit probe (`__conduits()`): per-segment emissiveIntensity of
 * the tube meshes (verification of the order-hint glow without screenshots).
 */
function ConduitProbe() {
  const scene = useThree((state) => state.scene);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    bridge.__conduits = () => {
      const out: number[] = [];
      scene.traverse((object) => {
        const mesh = object as { isMesh?: boolean; geometry?: { type?: string }; material?: { emissiveIntensity?: number } };
        if (mesh.isMesh && mesh.geometry?.type === 'TubeGeometry' && mesh.material && 'emissiveIntensity' in mesh.material) {
          out.push(+(mesh.material.emissiveIntensity ?? 0).toFixed(3));
        }
      });
      return out;
    };
    return () => {
      delete bridge.__conduits;
    };
  }, [scene]);
  return null;
}

export function TeatroRoom() {
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);
  // Rotating-stage gate (chained to the acoustic door): event-driven flip,
  // never per-frame state (rule 1) — the chain solves at most once.
  const [stageActive, setStageActive] = useState(
    () => useSaveStore.getState().puzzlesSolved.includes(CHAIN_ID),
  );

  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  useEffect(() => {
    const bridge = globalThis as unknown as Record<string, unknown>;
    const events: Array<{ event: string; payload: unknown; t: number }> = [];
    const offs = [
      gameEvents.on('chain:progress', (payload) => events.push({ event: 'chain:progress', payload, t: Math.round(performance.now()) })),
      gameEvents.on('chain:success', ({ chainId }) => {
        events.push({ event: 'chain:success', payload: { chainId }, t: Math.round(performance.now()) });
        if (chainId === CHAIN_ID) {
          stageActiveRef.current = true;
          setStageActive(true);
        }
      }),
      gameEvents.on('chain:failed', (payload) => events.push({ event: 'chain:failed', payload, t: Math.round(performance.now()) })),
      gameEvents.on('gate:dual-progress', (payload) => events.push({ event: 'gate:dual-progress', payload, t: Math.round(performance.now()) })),
      gameEvents.on('gate:dual-success', (payload) => events.push({ event: 'gate:dual-success', payload, t: Math.round(performance.now()) })),
      gameEvents.on('gate:dual-failed', (payload) => events.push({ event: 'gate:dual-failed', payload, t: Math.round(performance.now()) })),
    ];
    bridge.__startEcho = (id: string) => startResonatorEcho(id, RESONATOR_CONFIG.echoDurationS);
    bridge.__chainEvents = () => events;
    // Drive a gate receiver's accepted injection without aiming (same
    // end-of-pipeline shape as InjectSystem's finishWithEffect: effect set
    // + `frequency:injected` emitted; the effect table is empty here).
    bridge.__gateInject = (band: 'media' | 'alta') => {
      const receiver = GATE_RECEIVERS.find((entry) => entry.band === band);
      if (!receiver) {
        console.info(`[teatro] no gate receiver for band '${band}'`);
        return;
      }
      setReceiverCurrentEffect(receiver.id, {});
      gameEvents.emit('frequency:injected', {
        nodeId: receiver.id,
        hz: band === 'media' ? 440 : 880,
        phase: 1,
        band: band as Band,
        accepted: true,
        effect: {},
      });
    };
    bridge.__gateState = () => ({
      latched: useSaveStore.getState().puzzlesSolved.includes(GATE_ID),
    });
    bridge.__gateEvents = () => events.filter((entry) => entry.event.startsWith('gate:'));
    bridge.__teatro = () => ({ stageActive: stageActiveRef.current, events });
    bridge.__teleport = (x: number, z: number, y?: number) => requestTeleport(x, z, y);
    bridge.__player = () => ({ ...playerRuntime.position, yaw: playerRuntime.yaw });
    return () => {
      for (const off of offs) off();
      delete bridge.__startEcho;
      delete bridge.__chainEvents;
      delete bridge.__gateInject;
      delete bridge.__gateState;
      delete bridge.__gateEvents;
      delete bridge.__teatro;
      delete bridge.__teleport;
      delete bridge.__player;
    };
  }, []);

  // Dev-bridge mirror of the gate (event-driven writes only, never render).
  const stageActiveRef = useRef(stageActive);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    bridge.__stageActive = () => stageActiveRef.current;
    return () => {
      delete bridge.__stageActive;
    };
  }, []);

  return (
    <>
      {/* --- Floor + perimeter (self-contained dev room). ----------------- */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[20, 0.25, 14]} position={[0, -0.25, 0]} friction={0.9} />
        <CuboidCollider args={[20, 8, 0.5]} position={[0, 8, -14.5]} />
        <CuboidCollider args={[20, 8, 0.5]} position={[0, 8, 14.5]} />
        <CuboidCollider args={[0.5, 8, 14]} position={[-20.5, 8, 0]} />
        <CuboidCollider args={[0.5, 8, 14]} position={[20.5, 8, 0]} />
      </RigidBody>
      <mesh position={[0, -0.5, 0]} receiveShadow rotation-x={-Math.PI / 2}>
        <planeGeometry args={[40, 28]} />
        <meshStandardMaterial color={COLOR_GROUND} roughness={0.7} metalness={0.1} />
      </mesh>

      {/* --- Chain resonators + conductor + conduits (order hint). -------- */}
      {RESONATOR_POINTS.map((point, i) => (
        <Resonator
          key={CHAIN_ORDER[i]}
          id={CHAIN_ORDER[i]!}
          bands={[['baja', 'media', 'alta'][i] as 'baja' | 'media' | 'alta']}
          position={point}
          housingRotationY={0}
        />
      ))}
      <ResonanceChainConductor chainId={CHAIN_ID} order={CHAIN_ORDER} />
      <ResonanceConduits chainId={CHAIN_ID} points={RESONATOR_POINTS} />
      <ConduitProbe />

      {/* --- Mobile boxes: 3 desynced vertical cycles; each parks while its
           governance receiver holds an injection effect (RF-016). The
           box-seat prop rides INSIDE the carrier (RF-131, funicular
           convention): deck top = origin + 0.15 = prop base. */}
      {BOX_PLATFORMS.map((box) => (
        <MovingPlatform
          key={box.id}
          config={{
            id: box.id,
            mode: 'linear',
            axis: 'y',
            origin: box.origin,
            target: box.target,
            size: [4, 0.3, 1.6],
            cruiseSpeed: box.cruiseSpeed,
            accel: 1.5,
            dwellS: box.dwellS,
            initialDirection: box.initialDirection,
          }}
          frequency={{ receiverId: box.governance, slowSpeedScale: 0 }}
        >
          <group position={[0, 0.15, 0]}>
            <BlenderAsset asset="prop.n6.box-seat" />
          </group>
        </MovingPlatform>
      ))}
      {/* Governance receivers (park a box while its effect is in effect). */}
      {BOX_PLATFORMS.map((box) => (
        <FrequencyNode
          key={box.governance}
          id={box.governance}
          kind="receiver"
          bands={['media']}
          position={[box.origin[0], 1.2, box.origin[2] + 4]}
        />
      ))}

      {/* --- Rotating stage: rigid orbit disc (E07c angular carry) gated by
           the chain. Boarding steps (0.3 m, autostep). The stage-rig gear
           train stands behind the disc as dressing. */}
      <MovingPlatform
        config={{
          id: 'carrier.n6.stage',
          mode: 'rotor',
          origin: STAGE_CENTER,
          size: [8, 0.4, 8],
          angularSpeed: STAGE_ANGULAR_SPEED,
          active: stageActive,
        }}
      >
        {/* Stage visuals ride INSIDE the disc body (children replace the
            graybox default): drum + gold off-center marker so the spin
            reads, plus the brass rim of the scenario. */}
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[4, 4, 0.4, 40]} />
          <meshStandardMaterial color="#4a3a55" roughness={0.55} metalness={0.35} />
        </mesh>
        <mesh position={[2.2, 0.21, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[1.2, 1.2]} />
          <meshBasicMaterial color={WORLD_PALETTE.accentGold} />
        </mesh>
      </MovingPlatform>
      {[0.15, 0.45].map((h) => (
        <RigidBody key={`stage.step.${h}`} type="fixed" colliders={false} position={[0, h, 4.6]}>
          <CuboidCollider args={[1, 0.15, 0.5]} friction={0.9} />
          <mesh castShadow receiveShadow>
            <boxGeometry args={[2, 0.3, 1]} />
            <meshStandardMaterial color="#2c3856" roughness={0.6} metalness={0.15} />
          </mesh>
        </RigidBody>
      ))}
      <group position={[0, 0, 13]}>
        <BlenderAsset asset="prop.n6.stage-rig" />
      </group>

      {/* --- Dual gate PUZ-06-C (part 4): two band receivers sharing one
           acceptance window + the dual-band door in the west wall. ------- */}
      {GATE_RECEIVERS.map((receiver) => (
        <FrequencyNode
          key={receiver.id}
          id={receiver.id}
          kind="receiver"
          bands={[receiver.band]}
          position={receiver.position}
        />
      ))}
      <DualGateConductor
        gateId={GATE_ID}
        receivers={[
          { id: GATE_RECEIVERS[0]!.id, band: GATE_RECEIVERS[0]!.band },
          { id: GATE_RECEIVERS[1]!.id, band: GATE_RECEIVERS[1]!.band },
        ]}
      />
      <DualAcousticGate gateId={GATE_ID} />

      {/* --- Player -------------------------------------------------------- */}
      <Player position={SPAWN} />
    </>
  );
}
