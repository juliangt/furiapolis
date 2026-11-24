import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { SPAWN_CONFIG, type Band, type Vec3 } from '@/core/config';
import { WATER_CONFIG } from '@/core/config/water.config';
import { useSettingsStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import { FrequencyNode, Player, requestTeleport, setReceiverBusy, setReceiverCurrentEffect } from '@/entities';
import { getFrequencyNode } from '@/entities/frequencyNodeRuntime';
import { playerRuntime } from '@/entities/playerRuntime';
import { TargetingSystem } from '@/scene/TargetingSystem';
import { AbsorbSystem } from '@/scene/AbsorbSystem';
import { InjectSystem } from '@/scene/InjectSystem';
import { InvertSystem } from '@/scene/InvertSystem';
import { DiscardSystem } from '@/scene/DiscardSystem';
import { WaterChamber, FloatingPlatform } from '@/scene/WaterChamber';

/**
 * Dev-only WaterChamber verification room (E12 N4, issue #13 part 1).
 * Entered via `?scene=water` (see Experience.tsx). Graybox only.
 *
 * Validates the sealed-chamber system (SPEC 09 §N4):
 *
 * - PUMP: inject a MEDIA sample into `rx.n4.bomba` — the chamber FILLS at
 *   `WATER_CONFIG.pumpRate` while the effect holds (phase +1); inject with
 *   inverted phase (Q) to DRAIN. No effect = the level holds.
 * - FLOATS: two floating platforms ride the surface at fixed freeboard.
 *   Stand on one while pumping: the deck carries the player up/down with
 *   the SPEC 13 §5 contract (no sliding; frame-exact via `__player()` vs
 *   `__waterChambers()`). Ride a full fill to the upper disembark ledge.
 * - NO DAMAGE: the room deliberately mounts no DamageVolume/KillVolume —
 *   falling into the chamber is harmless (water never damages, SPEC 09 §N4;
 *   Kael cannot swim, so this sandbox keeps the tank shallow-walled and the
 *   deep-tank inaccessibility rule stays level-geometry territory, part 2).
 *
 * Dev bridges: `__teleport(x, z, y?)`, `__player()`, `__waterChambers()`,
 * `__pump(1|-1|0)` (same accepted-injection write the InjectSystem pipeline
 * performs, without aiming).
 */

const SPAWN: Vec3 = [-14, SPAWN_CONFIG.capsuleHeight / 2 + 0.1, 8];

const RECEIVER_ID = 'rx.n4.bomba';
/** Seconds an injected pump effect stays active (repeat injections). */
const EFFECT_HOLD_S = 15;
/** Raised dev-pump flag ignores the hold timer (explicit control). */
const CHAMBER = { minLevel: 0, maxLevel: 8 };

const COLOR_GROUND = '#1c2135';
const COLOR_WALL = '#2c3856';
const COLOR_LEDGE = '#3a4a6f';

/** Graybox block: fixed cuboid collider + flat mesh. */
function GrayBox({ position, size, color }: { position: Vec3; size: Vec3; color: string }) {
  return (
    <RigidBody type="fixed" colliders={false} position={position}>
      <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} friction={0.9} />
      <mesh castShadow receiveShadow>
        <boxGeometry args={size} />
          <meshStandardMaterial color={color} roughness={0.7} metalness={0.1} />
      </mesh>
    </RigidBody>
  );
}

/**
 * Effect-hold timer for the pump receiver (same placeholder contract the
 * platforms sandbox uses): clears `busy` + `currentEffect` EFFECT_HOLD_S
 * after each accepted injection so repeat injections are possible. Explicit
 * `__pump()` writes pause the timer while active. Game-clock delta (RF-137).
 */
function PumpEffectTimer({ receiverId }: { receiverId: string }) {
  const holdRef = useRef(0);

  useFrame(() => {
    const node = getFrequencyNode(receiverId);
    if (!node) return;
    if (node.currentEffect) {
      if (holdRef.current === 0) holdRef.current = EFFECT_HOLD_S;
      holdRef.current = Math.max(0, holdRef.current - getGameDelta());
      if (holdRef.current === 0) {
        setReceiverCurrentEffect(receiverId, null);
        setReceiverBusy(receiverId, false);
      }
    } else {
      holdRef.current = 0;
    }
  });

  return null;
}

export function WaterChamberRoom() {
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);

  // Gameplay scene: force the third-person player camera (sandbox pattern).
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  // Dev bridges (same pattern as the E02/E07c/E11 sandboxes).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    bridge.__teleport = (x: number, z: number, y?: number) => requestTeleport(x, z, y);
    bridge.__player = () => ({
      ...playerRuntime.position,
      grounded: playerRuntime.grounded,
      wading: playerRuntime.wading,
    });
    bridge.__pump = (pump: -1 | 0 | 1) => {
      if (pump === 0) {
        setReceiverCurrentEffect(RECEIVER_ID, null);
        setReceiverBusy(RECEIVER_ID, false);
      } else {
        setReceiverBusy(RECEIVER_ID, true);
        setReceiverCurrentEffect(RECEIVER_ID, { direction: pump });
      }
    };
    return () => {
      delete bridge.__teleport;
      delete bridge.__player;
      delete bridge.__pump;
    };
  }, []);

  return (
    <>
      {/* --- Frequency frame systems (absorb → inject loop). --------------- */}
      <TargetingSystem />
      <AbsorbSystem />
      <InjectSystem />
      <InvertSystem />
      <DiscardSystem />

      {/* --- Floor + perimeter (self-contained room). ---------------------- */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[20, 0.25, 14]} position={[0, -0.25, 0]} friction={0.9} />
        <CuboidCollider args={[0.5, 6, 14]} position={[-20.5, 6, 0]} />
        <CuboidCollider args={[0.5, 6, 14]} position={[20.5, 6, 0]} />
        <CuboidCollider args={[21, 6, 0.5]} position={[0, 6, -14.5]} />
        <CuboidCollider args={[21, 6, 0.5]} position={[0, 6, 14.5]} />
      </RigidBody>
      <mesh position={[0, -0.5, 0]} receiveShadow rotation-x={-Math.PI / 2}>
        <planeGeometry args={[41, 29]} />
        <meshStandardMaterial color={COLOR_GROUND} roughness={0.7} metalness={0.1} />
      </mesh>

      {/*
        --- The sealed chamber (east side of the room) -----------------------
        Tank interior 10×10 m (x 5..15, z -5..5), floor at y = −0.5 (the room
        floor slab — the drained sheet rests on it), full at y = 8. Sealed on
        three sides full height; the south side is a sluice entrance: wall
        only ABOVE y = 2.5, so at drained level Kael walks in, and once the
        water passes 2.5 the chamber is sealed (SPEC 09 §N4: geometry keeps
        deep water unreachable — the player can never be INSIDE above the
        sluice because the floats are the way up and the way out).
      */}
      <GrayBox position={[4.75, 5, 0]} size={[0.5, 10, 10]} color={COLOR_WALL} />
      <GrayBox position={[15.25, 5, 0]} size={[0.5, 10, 10]} color={COLOR_WALL} />
      <GrayBox position={[10, 5, -5.25]} size={[11, 10, 0.5]} color={COLOR_WALL} />
      {/* Sluice entrance: south wall only above y = 2.5. */}
      <GrayBox position={[10, 6.25, 5.25]} size={[11, 7.5, 0.5]} color={COLOR_WALL} />

      <WaterChamber
        id="chamber.n4.sandbox"
        center={[10, 0, 0]}
        size={[10, 10]}
        minLevel={CHAMBER.minLevel}
        maxLevel={CHAMBER.maxLevel}
        rate={WATER_CONFIG.pumpRate}
        receiverId={RECEIVER_ID}
      >
        {/* Floats: drained deck tops at ~0.12 (step in from the floor). */}
        <FloatingPlatform id="float.n4.principal" position={[10, 0]} size={[3, 0.4, 3]} />
        <FloatingPlatform id="float.n4.secundario" position={[7.5, -2.5]} size={[2, 0.3, 2]} color="#3f6f5f" />
      </WaterChamber>

      {/* Upper disembark ledge flush with the FULL-level deck top. */}
      <GrayBox position={[14.2, 4.05, 3]} size={[2, 8.1, 4]} color={COLOR_LEDGE} />

      {/* --- Pump station (west side): emitter + pump receiver. ------------ */}
      <FrequencyNode id="em.n4.bomba" kind="emitter" bands={['media'] satisfies Band[]} hz={45} position={[-10, 1.2, 6]} />
      <FrequencyNode
        id={RECEIVER_ID}
        kind="receiver"
        bands={['media'] satisfies Band[]}
        effects={{ media: { direction: 1 } }}
        housing="coil"
        position={[-10, 1.2, 2]}
      />
      <PumpEffectTimer receiverId={RECEIVER_ID} />

      {/* --- Player -------------------------------------------------------- */}
      <Player position={SPAWN} />
    </>
  );
}
