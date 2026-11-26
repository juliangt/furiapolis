import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { Group, InstancedMesh, Mesh, MeshStandardMaterial, Texture } from 'three';
import { Matrix4 } from 'three';
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import { RESONATOR_CONFIG, SPAWN_CONFIG, WORLD_PALETTE, type Vec3 } from '@/core/config';
import { audioEngine } from '@/core/audio';
import { gameEvents } from '@/core/events';
import { bandColor, bandColorAlt, type Band } from '@/core/config';
import {
  useCheckpointStore,
  useHarmonyStore,
  useSaveStore,
  useSettingsStore,
  useToolStore,
  type ToolMode,
} from '@/core/store';
import { classifyBand, createSlots, type ReceptorEffect } from '@/core/systems/frequency';
import { gameNowMs } from '@/core/time';
import { SAVE_STORAGE_KEY } from '@/core/systems/save';
import { describeSnapshot } from '@/core/store/checkpointStore';
import { requestTeleport } from '@/entities/playerRuntime';
import { targetingRuntime } from '@/core/systems/targeting';
import { TargetingSystem } from '@/scene/TargetingSystem';
import { InteractionSystem } from '@/scene/InteractionSystem';
import { InteractionMarkers } from '@/scene/InteractionMarkers';
import { AbsorbSystem } from '@/scene/AbsorbSystem';
import { InjectSystem } from '@/scene/InjectSystem';
import { InvertSystem } from '@/scene/InvertSystem';
import { DiscardSystem } from '@/scene/DiscardSystem';
import { PulseSystem } from '@/scene/PulseSystem';
import { RevealLayers } from '@/scene/vision/RevealLayers';
import { RevealCone } from '@/scene/vision/RevealCone';
import { ResonanceChainConductor } from '@/scene/ResonanceChainConductor';
import { VISION_CONFIG } from '@/core/config';
import {
  CalibrationStation,
  FrequencyNode,
  Player,
  bandPatternTexture,
  DamageVolume,
  DamageVolumeCoordinator,
  getCalibrationStations,
  getFrequencyNode,
  getDamageVolumes,
  getResonators,
  cancelResonatorEcho,
  startResonatorEcho,
  Resonator,
  type ResonatorProps,
  setEmitterActive,
  setReceiverBusy,
  setReceiverCurrentEffect,
  type FrequencyNodeProps,
  type DamageVolumeKind,
} from '@/entities';

/**
 * Dev-only frequency sandbox (E03 parts 3–9 / issue #4) — the E03 test room.
 *
 * Entered via `?scene=frequency` (see Experience.tsx), dev-gated like the
 * E02 game-feel sandbox. Instantiates emitters and receivers PURELY from the
 * declarative data array below — no per-node JSX.
 *
 * FULL LOOP (RF-010…RF-019, playable with keyboard+mouse):
 * - `WASD` move · `Shift` run · `Space` jump
 * - Aim at an emitter → hold `LMB` to ABSORB (0.8 s channel, movement
 *   slowed ×0.4; moving off target cancels) — RF-010/011
 * - `1`/`2`/`3` or mouse wheel select the active slot (HUD highlight) — RF-018
 * - Aim at a receiver → `RMB` to INJECT (0.3 s cast; band mismatch →
 *   informative rejection, matching band → placeholder mechanism reacts) —
 *   RF-012/015/016
 * - `Q` inverts the active slot's phase (gate rises→descends, spins/slide
 *   reverse) — RF-013
 * - Hold `R` 0.6 s for the RESONANCE PULSE (25 Stability, area event) —
 *   RF-014
 * - Bands read by color (ámbar/cian/carmesí-violeta) and by synthetic tone
 *   (core/audio) — RF-015
 *
 * The two `em.overlap.*` emitters sit angularly overlapped from the typical
 * aim position to demo SPEC 03 §7 case 3 (smallest angular distance wins).
 *
 * Dev console bridges (all mount-scoped):
 * - `__toggleEmitter(id, active)` — emitter inactive → reticle rejects; also
 *   cancels an in-flight absorb channel (§7 case 1).
 * - `__fillSlot(hz)` — fake-capture a sample into the active slot.
 * - `__setMode(mode)` — switch the tool mode ('absorb' | 'inject' | 'invert' | 'pulse').
 * - `__setReceiverBusy(id, busy)` — §7 case 2 busy rejection.
 * - `__lockTool()` / `__startCapture(id)` / `__stopCapture()` — Diapasón
 *   lock and channeling states (`locked-in-range`, `locked-diapason`).
 * - `__fall()` — death mid-channel → absorb cancels, slots keep checkpoint
 *   content on respawn (§7 case 5).
 * - `__die()` — desync death through the SAME respawn pipeline (`player:died`,
 *   RF-004): 1.2 s disarm → respawn at the last checkpoint snapshot.
 * - `__saveState()` — dumps the localStorage save + the in-memory respawn
 *   checkpoint snapshot; `__loadSave()` — re-applies the persistent save.
 * - `__toolState()` — prints slots + capture state (absorb observability).
 * - `__toolEvents()` — dumps the recorded tool event log (frequency:absorbed,
 *   frequency:injected/rejected, invert, pulse… — verification + audio-hook
 *   evidence; part 8's audio subscribes to these same bus events).
 * - `__audioState()` — WebAudio context state ('running' after a gesture).
 *
 * Part 6 (inject mode): `InjectSystem` runs the 0.3 s cast / 0.5 s cooldown
 * pipeline; each receiver has a placeholder mechanism (gate / platform /
 * coil) animated in `useFrame` from the runtime's `currentEffect` — spin
 * (`direction`/`speedScale`) or rise/descend (`targetState` × `direction`,
 * RF-013), then it clears `busy` after the placeholder duration so the next
 * injection can proceed.
 */

const SPAWN: Vec3 = [SPAWN_CONFIG.position[0], SPAWN_CONFIG.capsuleHeight / 2 + 0.1, 4];

// ---------------------------------------------------------------------------
// E04 phase-1 validation fixture (issue #5 / SPEC 04) — InstancedMesh +
// schematic-vision material swap. A decorative row of instanced pillars with
// NO physics bodies (visual only). If this renders correctly under the
// schematic material swap, `InstancedMesh` needs no fallback in the vision
// system (see SchematicVision.tsx implementation note).
// ---------------------------------------------------------------------------

/** Pillar count for the instanced validation row. */
const VISION_VALIDATION_PILLARS = 6;

function InstancedPillars() {
  const ref = useRef<InstancedMesh>(null);

  // One-shot instance matrix setup: a straight row along +x (no per-frame
  // work, no React state).
  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const matrix = new Matrix4();
    for (let i = 0; i < VISION_VALIDATION_PILLARS; i += 1) {
      mesh.setMatrixAt(i, matrix.makeTranslation(-7.5 + i * 3, 1, 8.5));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    // Not a RigidBody on purpose: pure visual fixture for the vision pass.
    <instancedMesh ref={ref} args={[undefined, undefined, VISION_VALIDATION_PILLARS]} castShadow>
      <boxGeometry args={[0.6, 2, 0.6]} />
      <meshStandardMaterial color={COLOR_PEDESTAL} roughness={0.6} metalness={0.15} />
    </instancedMesh>
  );
}

const COLOR_GROUND = '#1c2135';
const COLOR_PEDESTAL = '#3d4a70';

// ---------------------------------------------------------------------------
// E04 phase-4 examples (issue #5 / SPEC 04 §2 pass 3) — ghost reveal layers.
// Cables/pipes flagged `userData.revealLayer` are invisible in normal mode and
// render ONLY while schematic vision is active, with the shared translucent
// ghost material owned by `RevealLayers`. Pure visual props: NO physics
// bodies. A placeholder vision cone (E09 will feed real FSM data) opens from
// the NW corner. The reveal API only reads `userData.revealLayer` — no imports
// from entities/ or level code; the scene composes.
//
// Dev console bridge: `__revealState()` dumps per-mesh reveal-layer state
// (layer, visibility, ghost material) for verification.
// ---------------------------------------------------------------------------

/** E09 placeholder cone params (pure data; real values come from the FSM later).
 *  Placed in the NW corner so the spawn view sees it unobstructed. */
const E04_PLACEHOLDER_CONE = {
  origin: [-8, 1.6, -10] as [number, number, number],
  direction: [0.35, -0.15, 1] as [number, number, number],
  angle: VISION_CONFIG.coneDefaults.angle,
  distance: VISION_CONFIG.coneDefaults.distance,
};

function GhostInfrastructure() {
  return (
    <group>
      {/* Cables: three thin lines crossing under the room, flagged 'cables'. */}
      {[-6, 0, 6].map((x) => (
        <mesh
          key={`cable-${x}`}
          position={[x, 0.06, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          userData={{ revealLayer: 'cables' }}
        >
          <cylinderGeometry args={[0.03, 0.03, 20, 6]} />
          <meshStandardMaterial color="#222" />
        </mesh>
      ))}
      {/* Pipes: two wider conduits running along the east wall, flagged 'pipes'. */}
      {[1.5, 2.2].map((y) => (
        <mesh
          key={`pipe-${y}`}
          position={[15.5, y, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          userData={{ revealLayer: 'pipes' }}
        >
          <cylinderGeometry args={[0.12, 0.12, 22, 10]} />
          <meshStandardMaterial color="#5a4632" roughness={0.5} metalness={0.4} />
        </mesh>
      ))}
      {/* Vision-cone layer placeholder (E09 replaces with FSM-driven cones). */}
      <RevealCone {...E04_PLACEHOLDER_CONE} />
    </group>
  );
}

/**
 * Dev console bridge (`__revealState()`): per-mesh reveal-layer state
 * (layer id, visibility, material) for E04 phase-4 verification.
 */
function RevealDebugBridge() {
  const scene = useThree((state) => state.scene);
  useEffect(() => {
    (window as unknown as Record<string, unknown>).__revealState = () => {
      const out: Array<{ layer: string; visible: boolean; material: string }> = [];
      scene.traverse((object) => {
        // Walk ancestors so Group-level tags (e.g. RevealCone) are reported too.
        let layer: unknown = object.userData[VISION_CONFIG.revealTag];
        for (let node = object.parent; node && typeof layer !== 'string'; node = node.parent) {
          layer = node.userData[VISION_CONFIG.revealTag];
        }
        if (typeof layer === 'string' && (object as Mesh).isMesh) {
          const material = (object as Mesh).material;
          out.push({
            layer,
            visible: object.visible,
            material: Array.isArray(material) ? 'array' : material.type,
          });
        }
      });
      return out;
    };
    return () => {
      delete (window as unknown as Record<string, unknown>).__revealState;
    };
  }, [scene]);
  return null;
}

/**
 * Declarative node layout (single source of truth for this test scene).
 *
 * Full E03 deliverable loop (part 9): 3 emitters (one per band) facing 3
 * receivers — compuerta baja / plataforma media / bobina alta — plus the
 * multi-band receiver `rx.multi.1` exercising the per-band effect table
 * (§7 case 6). All declarations are data: adding a receiver needs no
 * Diapasón code (RF-016).
 */
const TEST_NODES: FrequencyNodeProps[] = [
  { id: 'em.baja.1', kind: 'emitter', bands: ['baja'], hz: 18.5, position: [-4, 1.2, -3] },
  { id: 'em.media.1', kind: 'emitter', bands: ['media'], hz: 45, position: [0, 1.2, -5] },
  { id: 'em.alta.1', kind: 'emitter', bands: ['alta'], hz: 92, position: [4, 1.2, -3] },
  {
    id: 'rx.baja.1',
    kind: 'receiver',
    bands: ['baja'],
    // Compuerta baja: targetState opens it (rise); an inverted sample
    // (RF-013) negates `direction`, so the gate DESCENDS (close) instead.
    effects: { baja: { targetState: 'gate.open' } satisfies ReceptorEffect },
    position: [-4, 1.2, 3],
  },
  {
    id: 'rx.media.1',
    kind: 'receiver',
    bands: ['media'],
    // Plataforma media: slides with speedScale × direction; phase -1 flips it.
    effects: { media: { speedScale: 0.6, direction: 1 } satisfies ReceptorEffect },
    position: [0, 1.2, 5],
  },
  {
    id: 'rx.alta.1',
    kind: 'receiver',
    bands: ['alta'],
    // Bobina alta: spins at speedScale; phase -1 reverses the spin.
    effects: { alta: { speedScale: 1 } satisfies ReceptorEffect },
    position: [4, 1.2, 3],
  },
  {
    id: 'rx.multi.1',
    kind: 'receiver',
    bands: ['baja', 'media', 'alta'],
    effects: { baja: { direction: -1 }, alta: { targetState: 'gate.open' } },
    position: [4, 1.2, 5],
  },
  // SPEC 03 §7 case 3: two angularly overlapped emitters — from the spawn
  // view both fall inside the 6° aim cone; the more centered one wins.
  { id: 'em.overlap.a', kind: 'emitter', bands: ['media'], hz: 50, position: [-8, 1.2, -3] },
  { id: 'em.overlap.b', kind: 'emitter', bands: ['alta'], hz: 90, position: [-9, 1.2, -3] },
  // RF-017 (SPEC 03 §1.2): nullifier emitter — ACTIVE, emits the special
  // 0 Hz braking sample (band `null`, renders WHITE). Standard receivers
  // reject it with `0hz`; only `acceptsZeroHz` receivers take it.
  { id: 'em.nul.1', kind: 'emitter', bands: [], hz: 0, position: [-8, 1.2, 3] },
  {
    id: 'rx.zero.1',
    kind: 'receiver',
    bands: [],
    acceptsZeroHz: true,
    position: [-8, 1.2, 5],
  },
];

// ---------------------------------------------------------------------------
// E14 part 1 (issue #15) — Resonator echo validation: two resonators that
// accept the standard injections and echo for 20 s (decaying ring + sustained
// band tone). Dev bridge `__resonatorState()` dumps the echo runtimes; the
// echo lifecycle events (`resonator:echo-*`) land in `__toolEvents()` too.
// ---------------------------------------------------------------------------
const TEST_RESONATORS: ResonatorProps[] = [
  // Placed behind the emitter row (-z) so the spawn aim direction frames a
  // resonator for the inject validation path.
  { id: 'res.baja.1', bands: ['baja'], position: [-4, 1.2, -8] },
  { id: 'res.media.1', bands: ['media'], position: [0, 1.2, -9.5] },
  // E14 part 2: the third resonator completes the chain puzzle fixture.
  { id: 'res.alta.1', bands: ['alta'], position: [4, 1.2, -11] },
];

/**
 * E14 part 2 (issue #15) — the chain fixture: baja → media → alta opens the
 * placeholder acoustic door; wrong order or an echo expiring mid-chain soft
 * resets (echoes cancel + dissonant sting, no damage). Solved state latches
 * via `saveStore.markPuzzleSolved('PUZ-06-A')` (RF-087: survives death /
 * respawn / reload — the door restores open). Dev bridges: `__chainState()`
 * dumps the chain latch + resonator echoes; chain events land in
 * `__toolEvents()`.
 */
const CHAIN_ID = 'PUZ-06-A';
const CHAIN_ORDER = ['res.baja.1', 'res.media.1', 'res.alta.1'] as const;

/**
 * Placeholder acoustic door (part 2 stand-in — parts 3/4 refine the real
 * `PUZ-06` gate): a kinematic slab blocking the alcove behind the resonators
 * that RISES on `chain:success` and flashes on `chain:failed` (diegetic
 * visual reset feedback alongside the cancelled echo rings). Latched open
 * from the save on mount (RF-087); no per-frame React state (rule 1).
 */
function AcousticDoorPlaceholder({ chainId }: { chainId: string }) {
  const bodyRef = useRef<RapierRigidBody>(null);
  const materialRef = useRef<MeshStandardMaterial>(null);
  const openRef = useRef(false);
  const flashRemainingRef = useRef(0);

  useEffect(() => {
    // RF-087 restore: a solved chain starts with the door already open.
    if (useSaveStore.getState().puzzlesSolved.includes(chainId)) openRef.current = true;
    return gameEvents.on('chain:success', ({ chainId: solvedId }) => {
      if (solvedId === chainId) openRef.current = true;
    });
  }, [chainId]);

  // One subscription shared by every mounted door copy would be wasteful —
  // the sandbox mounts exactly one; the flash listens per instance (dev-only).
  useEffect(() => {
    return gameEvents.on('chain:failed', ({ chainId: failedId }) => {
      if (failedId === chainId && !openRef.current) flashRemainingRef.current = 0.9;
    });
  }, [chainId]);

  const baseY = 1.4;
  useFrame((_, delta) => {
    const body = bodyRef.current;
    if (body) {
      const targetY = openRef.current ? baseY + 2.6 : baseY;
      const y = body.translation().y + (targetY - body.translation().y) * Math.min(1, delta * 3);
      body.setNextKinematicTranslation({ x: 0, y, z: -11.8 });
    }
    const material = materialRef.current;
    if (material) {
      if (flashRemainingRef.current > 0) {
        flashRemainingRef.current = Math.max(0, flashRemainingRef.current - delta);
        material.emissive.set('#C84B5A');
        material.emissiveIntensity = 2.2 * (flashRemainingRef.current / 0.9);
      } else if (!openRef.current) {
        material.emissive.set('#45C8D8');
        material.emissiveIntensity = 0.35;
      } else {
        material.emissive.set('#45C8D8');
        material.emissiveIntensity = 0.8;
      }
    }
  });

  return (
    <RigidBody
      ref={bodyRef}
      type="kinematicPosition"
      colliders={false}
      position={[0, baseY, -11.8]}
    >
      <CuboidCollider args={[1.6, 1.4, 0.15]} />
      <mesh castShadow>
        <boxGeometry args={[3.2, 2.8, 0.3]} />
        <meshStandardMaterial
          ref={materialRef}
          color="#3d4a70"
          emissive="#45C8D8"
          emissiveIntensity={0.35}
          roughness={0.5}
          metalness={0.3}
        />
      </mesh>
    </RigidBody>
  );
}

// ---------------------------------------------------------------------------
// E05 part 2 examples (damage volumes / SPEC 05 §1.1) — declared as plain
// level data like TEST_NODES. Placed along the SOUTH wall (z ≈ 9) and the
// east side, well clear of the E03 emitter/receiver puzzle path (z -5…5),
// so rates and cooldowns are verifiable without blocking the loop:
// - steam-jet (20/s while inside): walk into the churning white box.
// - desync-zone (5/s): purple volume; release a Resonance Pulse (`R` hold)
//   → 8 s immunity, damage stops (only the desync source is annulled).
// - electric-coil (30/contact, 1 s cooldown owned by the store): stand in
//   the small box; the coil electrode flashes per APPLIED contact, so one
//   flash = one 30-point bite even while staying inside.
// - turret-beam (25/s): placeholder geometry for the future turret drain.
// `DamageVolumeCoordinator` (mounted AFTER the volumes) ticks the harmony
// store ONCE per frame; dev bridges `__harmonyState()` prints Stability and
// `__setStability(v)` forces a value (E05 part 3 feedback verification).
// ---------------------------------------------------------------------------
const TEST_DAMAGE_VOLUMES: Array<{
  id: string;
  kind: DamageVolumeKind;
  position: Vec3;
  size: Vec3;
}> = [
  { id: 'dv.steam.1', kind: 'steam-jet', position: [8, 1, 9], size: [2, 2, 2] },
  { id: 'dv.desync.1', kind: 'desync-zone', position: [-8, 1, 9], size: [3, 2, 3] },
  { id: 'dv.coil.1', kind: 'electric-coil', position: [12, 1, 4], size: [1.5, 1.5, 1.5] },
  { id: 'dv.turret.1', kind: 'turret-beam', position: [12, 1, -4], size: [1, 2.5, 1] },
];

// ---------------------------------------------------------------------------
// E05 part 4 (issue #6 / SPEC 05 §2) — Calibration Station, declared as plain
// level data like everything else. Placed on the spawn axis so the full E05
// loop is playable: take damage in a volume → walk back → press E → 2 s
// channel (movement locked) → Stability restores to 100, low bell +
// emissive pulse, and `checkpoint:requested {stationId, levelId}` fires on
// the bus (part 5's save system will consume it).
// ---------------------------------------------------------------------------
const TEST_CALIBRATION_STATIONS: Array<{
  id: string;
  levelId: string;
  position: Vec3;
}> = [{ id: 'st-n1-01', levelId: 'frequency-sandbox', position: [0, 0, 8.5] }];

/** Pedestal so nodes read as physical objects (visual only, no gameplay). */
function Pedestal({ position }: { position: Vec3 }) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <cylinderGeometry args={[0.6, 0.7, 1, 12]} />
      <meshStandardMaterial color={COLOR_PEDESTAL} roughness={0.6} metalness={0.15} />
    </mesh>
  );
}

// ---------------------------------------------------------------------------
// Placeholder receiver mechanisms (part 6) — simple reactions hooked to the
// runtime's `currentEffect`. R3F refs animated in useFrame: no per-frame
// React state. The scene clears `busy` + `currentEffect` after the
// placeholder duration so §7 case 2's busy window is observable and the
// next injection can proceed.
// ---------------------------------------------------------------------------

/** Placeholder effect duration in s (sandbox-only; real effects live in puzzle data). */
const PLACEHOLDER_EFFECT_DURATION = 2;
const MECHANISM_Y = 0.5;

/**
 * Band-colored mechanism material: emissive from the shared band palette
 * (`bandColor` — single chromatic source for normal AND vision modes) plus
 * the colorblind pattern overlay (SPEC 04 §6) as a shared alpha map when
 * `colorblind` is on. `needsUpdate` bumps once per toggle (shader defines
 * change when a map is added/removed); never per frame.
 */
function MechanismMaterial({
  band,
  baseColor,
  emissiveIntensity,
  colorblind,
}: {
  band: Band;
  baseColor: string;
  emissiveIntensity: number;
  colorblind: boolean;
}) {
  const patternTexture = useMemo<Texture | null>(
    () => (colorblind ? bandPatternTexture(band) : null),
    [colorblind, band],
  );
  const materialRef = useRef<MeshStandardMaterial>(null);
  useEffect(() => {
    if (materialRef.current) materialRef.current.needsUpdate = true;
  }, [patternTexture]);
  return (
    <meshStandardMaterial
      ref={materialRef}
      color={baseColor}
      emissive={bandColor(band)}
      emissiveIntensity={emissiveIntensity}
      alphaMap={patternTexture ?? undefined}
      transparent={colorblind}
    />
  );
}

type MechanismKind = 'coil' | 'platform' | 'gate';

/** Which placeholder mechanism each test receiver drives. */
const RECEIVER_MECHANISMS: Record<string, MechanismKind> = {
  'rx.baja.1': 'gate',
  'rx.media.1': 'platform',
  'rx.alta.1': 'coil',
  'rx.multi.1': 'coil',
};

/**
 * Placeholder mechanism actor: reads the receiver runtime's `currentEffect`
 * each frame and animates accordingly. `targetState` → rises (gate opens);
 * otherwise spins with `speedScale` × `direction` (§7 case 6: per-band
 * effect from the table). Idles back to its base transform when cleared.
 */
function ReceiverMechanism({ id, kind }: { id: string; kind: MechanismKind }) {
  const groupRef = useRef<Group>(null);
  const elapsedRef = useRef(0);
  // Colorblind band pattern (SPEC 04 §6): store-driven, no per-frame React.
  const colorblindMode = useSettingsStore((state) => state.colorblindMode);

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;
    const effect = getFrequencyNode(id)?.currentEffect ?? null;

    if (!effect) {
      // Ease back to the base pose (cheap lerp; no React state).
      group.position.y += (MECHANISM_Y - group.position.y) * Math.min(1, delta * 4);
      group.position.x += (0 - group.position.x) * Math.min(1, delta * 4);
      return;
    }

    elapsedRef.current += delta;
    const speed = effect.speedScale ?? 1;
    const direction = effect.direction ?? 1;
    if (effect.targetState) {
      // Gate semantics (RF-013): direction 1 rises (opens), direction -1 —
      // delivered when the sample's phase is inverted — descends (closes).
      group.position.y = Math.min(
        MECHANISM_Y + 1.2,
        Math.max(MECHANISM_Y - 0.6, group.position.y + delta * 2 * speed * direction),
      );
    } else {
      // Spin / slide with the effect's speed and direction.
      group.rotation.y += delta * 3 * speed * direction;
      group.position.x = Math.max(-1, Math.min(1, group.position.x + delta * direction * speed));
    }

    if (elapsedRef.current >= PLACEHOLDER_EFFECT_DURATION) {
      elapsedRef.current = 0;
      setReceiverCurrentEffect(id, null);
      setReceiverBusy(id, false);
    }
  });

  return (
    <group
      ref={groupRef}
      position={[0, MECHANISM_Y, 0]}
      // Band mechanisms keep their band colors under schematic vision
      // (SPEC 04 §3: "mecanismos de banda" get fill + outline in their band
      // color, they are NOT flattened) — same exclusion as FrequencyNode.
      userData={{ excludeVision: true }}
    >
      {/* Mechanism colors come from the SINGLE band palette (SPEC 03 §1.1
          via `bandColor`): coil = alta (carmesí→violeta gradient endpoints),
          platform = media (cian), gate = baja (ámbar). Colorblind mode adds
          the per-band pattern overlay (SPEC 04 §6) via a shared alpha map. */}
      {kind === 'coil' && (
        <mesh castShadow>
          <torusKnotGeometry args={[0.18, 0.06, 48, 8]} />
          <MechanismMaterial
            band="alta"
            baseColor={bandColorAlt('alta')}
            emissiveIntensity={0.8}
            colorblind={colorblindMode}
          />
        </mesh>
      )}
      {kind === 'platform' && (
        <mesh castShadow>
          <boxGeometry args={[0.7, 0.12, 0.7]} />
          <MechanismMaterial
            band="media"
            baseColor="#8fd3ff"
            emissiveIntensity={0.5}
            colorblind={colorblindMode}
          />
        </mesh>
      )}
      {kind === 'gate' && (
        <mesh castShadow>
          <boxGeometry args={[0.9, 0.9, 0.12]} />
          <MechanismMaterial
            band="baja"
            baseColor="#e8b45a"
            emissiveIntensity={0.5}
            colorblind={colorblindMode}
          />
        </mesh>
      )}
    </group>
  );
}

/**
 * Dev console bridges standing in for the future inject/puzzle system and
 * Part 5 mode inputs, so every RF-101 reticle state is observable now.
 * Mount-scoped, never touched per frame.
 */
function useSandboxDevBridges(nodes: readonly FrequencyNodeProps[]) {
  useEffect(() => {
    const bridge = window as unknown as Record<string, unknown>;
    const tool = useToolStore.getState;
    // Tool event recorder (verification evidence): every tool-bus event is
    // appended to a capped ring so the full loop can be asserted from the
    // console. Part 8's audio hooks subscribe to these same events.
    const toolEventLog: Array<{ event: string; payload: unknown; t: number }> = [];
    const watchedEvents = [
      'frequency:absorb-start',
      'frequency:absorbed',
      'tool:absorb-tick',
      'frequency:injected',
      'frequency:rejected',
      'tool:invert-toggled',
      'tool:mode-changed',
      'tool:slot-changed',
      'tool:locked',
      'tool:unlocked',
      'pulse:released',
      'pulse:rejected',
      'resonator:echo-started',
      'resonator:echo-expired',
      'resonator:echo-cancelled',
      'chain:progress',
      'chain:success',
      'chain:failed',
    ] as const;
    const offEvents = watchedEvents.map((event) =>
      gameEvents.on(event, (payload) => {
        toolEventLog.push({ event, payload, t: Math.round(performance.now()) });
        if (toolEventLog.length > 200) toolEventLog.shift();
      }),
    );
    bridge.__toolEvents = () => toolEventLog;
    // WebAudio health probe (RF-015 sound verification aid).
    bridge.__audioState = () => audioEngine.contextState;
    // E05 part 2: Stability observability for the damage-volume examples.
    bridge.__harmonyState = () => {
      const harmony = useHarmonyStore.getState();
      console.info(
        '[frequency-sandbox] stability:',
        harmony.stability.toFixed(1),
        '— tier:',
        harmony.feedback.tier,
        '— pulse immunity:',
        `${harmony.pulseImmunityRemainingS.toFixed(2)}s`,
        '— electric cooldown clock:',
        `${harmony.electricContactElapsedS.toFixed(2)}s`,
        '— volumes:',
        getDamageVolumes().map((v) => `${v.id}${v.inside ? '(player-in)' : ''}`).join(', '),
        '— stations:',
        getCalibrationStations()
          .map((s) => `${s.id}${s.channeling ? `(channeling ${(s.progress * 100).toFixed(0)}%)` : ''}(x${s.completionCount})`)
          .join(', '),
      );
      return {
        stability: harmony.stability,
        feedback: harmony.feedback,
        pulseImmunityRemainingS: harmony.pulseImmunityRemainingS,
        electricContactElapsedS: harmony.electricContactElapsedS,
        desynced: harmony.desynced,
        volumes: getDamageVolumes(),
        stations: getCalibrationStations(),
      };
    };
    // E05 part 3: force a Stability value to verify feedback legibility and
    // reversibility without standing in a damage volume.
    bridge.__setStability = (value: number) => {
      const clamped = Math.min(100, Math.max(0, value));
      useHarmonyStore.getState().setStability(clamped, 'dev-bridge');
      console.info(`[frequency-sandbox] stability → ${clamped.toFixed(1)}`);
    };
    bridge.__toggleEmitter = (id: string, active: boolean) => {
      console.info(`[frequency-sandbox] emitter ${id} → ${active ? 'active' : 'inactive'}`);
      setEmitterActive(id, active);
    };
    bridge.__unlockSlots = (count: number) => {
      // Dev-only campaign unlock stand-in (RF-019): rebuild slots with the
      // pure `createSlots` so HUD/selection behave exactly like a real unlock.
      useToolStore.setState({ slots: createSlots(Math.min(3, Math.max(1, count))) });
      console.info(`[frequency-sandbox] slots unlocked → ${count}`);
    };
    bridge.__fillSlot = (hz: number) => {
      const band = classifyBand(hz);
      // `hz === 0` fills the special 0 Hz sample (RF-017 / SPEC 03 §1.2,
      // band `null`); other out-of-band values stay rejected.
      if (!band && hz !== 0) {
        console.info(`[frequency-sandbox] ${hz} Hz is out of band; slot untouched`);
        return;
      }
      tool().commitCaptureToActiveSlot({
        emitterId: 'dev',
        sample: { hz, phase: 1, band, sourceId: 'dev' },
      });
      console.info(`[frequency-sandbox] active slot filled with ${hz} Hz (${band ?? 'special'})`);
    };
    bridge.__setMode = (mode: ToolMode) => {
      tool().setMode(mode);
      console.info(`[frequency-sandbox] tool mode → ${mode}`);
    };
    bridge.__setReceiverBusy = (id: string, busy: boolean) => {
      console.info(`[frequency-sandbox] receiver ${id} busy=${busy}`);
      setReceiverBusy(id, busy);
    };
    bridge.__lockTool = () => {
      // Game-time domain (RF-137): the lock expires on gameNowMs(), ticked
      // per frame by the GameClockDriver (survives pauses).
      tool().lockTool(gameNowMs());
      console.info('[frequency-sandbox] Diapasón locked (chillido)');
    };
    bridge.__startCapture = (id: string) => {
      tool().startCapture(id);
      console.info(`[frequency-sandbox] channeling ${id} (reticle → locked-in-range)`);
    };
    bridge.__stopCapture = () => {
      tool().cancelCapture();
      console.info('[frequency-sandbox] channeling cancelled');
    };
    // Integration-test aid: teleport the player to (x, z) keeping altitude,
    // so damage volumes / the station can be reached without walking (the
    // embedded-browser rAF throttling makes synthetic-key navigation coarse).
    bridge.__teleport = (x: number, z: number) => {
      requestTeleport(x, z);
      console.info(`[frequency-sandbox] teleport requested → (${x}, ${z})`);
    };
    bridge.__fall = () => {
      console.info('[frequency-sandbox] player fell (death path, §7 case 5)');
      gameEvents.emit('player:fell', { sourceId: 'dev' });
    };
    // E05 part 7: desync death through the SAME respawn pipeline (RF-004).
    bridge.__die = () => {
      console.info('[frequency-sandbox] desync death (player:died → checkpoint respawn)');
      gameEvents.emit('player:died', { sourceId: 'dev' });
    };
    // E05 part 7: dump the persistent save (localStorage) + the in-memory
    // respawn checkpoint snapshot (save/reload round-trip evidence).
    bridge.__saveState = () => {
      let persisted: unknown;
      try {
        persisted = JSON.parse(localStorage.getItem(SAVE_STORAGE_KEY) ?? 'null');
      } catch {
        persisted = 'unreadable';
      }
      const snapshot = useCheckpointStore.getState().snapshot;
      const out = { persisted, checkpoint: snapshot };
      console.info('[frequency-sandbox] save state:', JSON.stringify(out, null, 2));
      if (snapshot) console.info('[frequency-sandbox] checkpoint:', describeSnapshot(snapshot));
      return out;
    };
    // Optional reload path: re-read + apply the localStorage save (boot
    // semantics) without restarting the page.
    bridge.__loadSave = () => {
      useSaveStore.getState().loadSave();
      console.info('[frequency-sandbox] save loaded from localStorage (see __saveState)');
    };
    bridge.__resonatorState = () => {
      const out = getResonators().map((r) => ({
        id: r.id,
        phase: r.echo.phase,
        remainingS: Number(r.echo.remainingS.toFixed(2)),
        durationS: r.echo.durationS,
      }));
      console.info('[frequency-sandbox] resonators:', JSON.stringify(out));
      return out;
    };
    // E14 part 1: drive the echo lifecycle directly (same runtime entry the
    // accepted-injection listener calls) — verification without aiming, and
    // Part 2's chain-controller test hook.
    bridge.__startEcho = (id: string, durationS?: number) => {
      const ok = startResonatorEcho(id, durationS ?? RESONATOR_CONFIG.echoDurationS);
      console.info(`[frequency-sandbox] echo ${ok ? 'started' : 'NOT FOUND'}: ${id}`);
      return ok;
    };
    bridge.__cancelEcho = (id: string) => {
      const ok = cancelResonatorEcho(id);
      console.info(`[frequency-sandbox] echo ${ok ? 'cancelled' : 'was not active'}: ${id}`);
      return ok;
    };
    // E14 part 2: chain observability — required order, latch state and the
    // live echo windows of the chain resonators (verification aid).
    bridge.__chainState = () => {
      const solved = useSaveStore.getState().puzzlesSolved.includes(CHAIN_ID);
      const resonators = getResonators()
        .filter((r) => (CHAIN_ORDER as readonly string[]).includes(r.id))
        .map((r) => ({
          id: r.id,
          phase: r.echo.phase,
          remainingS: Number(r.echo.remainingS.toFixed(2)),
        }));
      const out = { chainId: CHAIN_ID, order: CHAIN_ORDER, solved, resonators };
      console.info('[frequency-sandbox] chain:', JSON.stringify(out));
      return out;
    };
    bridge.__toolState = () => {
      const { slots, activeSlotIndex, capture } = tool();
      console.info(
        '[frequency-sandbox] slots:',
        slots.map((s, i) => {
          const mark = i === activeSlotIndex ? '*' : '';
          return s.kind === 'filled' ? `${mark}${s.sample.hz}Hz(${s.sample.band})` : `${mark}${s.kind}`;
        }).join(' | '),
        '— capture:',
        capture.active ? `${capture.sourceId} @ ${(capture.progress * 100).toFixed(0)}%` : 'idle',
        '— target:',
        targetingRuntime.targetId ?? 'none',
        targetingRuntime.state,
      );
    };
    console.info(
      '[frequency-sandbox] emitters:',
      nodes.filter((n) => n.kind === 'emitter').map((n) => n.id).join(', '),
      '— controls: WASD move · Shift run · Space jump · LMB hold=absorb · RMB=inject · Q=invert · R hold=pulse · 1/2/3 or wheel=slot',
      '— bridges: __toggleEmitter, __fillSlot(hz), __unlockSlots(n), __setMode(mode), __setReceiverBusy, __lockTool, __startCapture(id), __stopCapture(), __fall(), __die(), __saveState(), __loadSave(), __toolState(), __toolEvents(), __audioState(), __harmonyState(), __setStability(v)',
      '— E05: damage volumes along the south/east walls · calibration station `st-n1-01` at (0, 8.5): press E nearby to restore Stability (2 s channel) — calibrating sets the respawn checkpoint (death → respawn at the station, slots/stability restored; balance decisions survive death, RF-044)',
    );
    return () => {
      for (const off of offEvents) off();
      delete bridge.__toolEvents;
      delete bridge.__resonatorState;
      delete bridge.__startEcho;
      delete bridge.__cancelEcho;
      delete bridge.__chainState;
      delete bridge.__audioState;
      delete bridge.__harmonyState;
      delete bridge.__setStability;
      delete bridge.__unlockSlots;
      delete bridge.__toggleEmitter;
      delete bridge.__fillSlot;
      delete bridge.__setMode;
      delete bridge.__setReceiverBusy;
      delete bridge.__lockTool;
      delete bridge.__startCapture;
      delete bridge.__stopCapture;
      delete bridge.__teleport;
      delete bridge.__fall;
      delete bridge.__die;
      delete bridge.__saveState;
      delete bridge.__loadSave;
      delete bridge.__toolState;
    };
  }, [nodes]);
}

export function FrequencyScene() {
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);

  // The frequency sandbox is a gameplay scene: third-person player camera.
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  // SPEC 03 §7 case 5 / E05 part 7: capture the session baseline checkpoint
  // at spawn (in-memory only — no localStorage write, per SPEC 05 §3) so a
  // death before any calibration respawns at spawn with the spawn slots.
  useEffect(() => {
    useCheckpointStore.getState().capture({
      levelId: 'frequency-sandbox',
      stationId: null,
      position: { x: SPAWN[0], y: 0, z: SPAWN[2] },
      yaw: SPAWN_CONFIG.yaw,
    });
  }, []);

  useSandboxDevBridges(TEST_NODES);

  return (
    <>
      {/* --- Targeting frame system (RF-101): writes the targeting snapshot. */}
      <TargetingSystem />
      {/* --- Interaction prompts (RF-007/RF-102): single-owner E edge for the
           CalibrationStations mounted below. ------------------------------ */}
      <InteractionSystem />
      <InteractionMarkers />
      {/* --- Absorb mode (part 5): runs after targeting in the frame order. */}
      <AbsorbSystem />
      {/* --- Inject mode (part 6): cast + cooldown + informative rejection. */}
      <InjectSystem />
      {/* --- Invert mode (part 7): pressed-edge phase toggle on the slot. --- */}
      <InvertSystem />
      <DiscardSystem />
      {/* --- Pulse mode (part 7): 0.6 s hold -> area event + Stability cost. */}
      <PulseSystem />

      {/* --- Floor + perimeter (self-contained like the E02 sandbox). ------ */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[16, 0.25, 12]} position={[0, -0.25, 0]} friction={0.9} />
        <CuboidCollider args={[16, 7, 0.5]} position={[0, 7, -12.5]} />
        <CuboidCollider args={[16, 7, 0.5]} position={[0, 7, 12.5]} />
        <CuboidCollider args={[0.5, 7, 12]} position={[-16.5, 7, 0]} />
        <CuboidCollider args={[0.5, 7, 12]} position={[16.5, 7, 0]} />
      </RigidBody>
      <mesh position={[0, -0.5, 0]} receiveShadow rotation-x={-Math.PI / 2}>
        <planeGeometry args={[32, 24]} />
        <meshStandardMaterial color={COLOR_GROUND} roughness={0.7} metalness={0.1} />
      </mesh>

      {/* --- Nodes purely from data: pedestal + FrequencyNode per entry. --- */}
      {TEST_NODES.map((node) => {
        const mechanism = node.kind === 'receiver' ? RECEIVER_MECHANISMS[node.id] : undefined;
        return (
          <group key={node.id}>
            <Pedestal position={[node.position?.[0] ?? 0, 0.5, node.position?.[2] ?? 0]} />
            <FrequencyNode {...node} />
            {/* Placeholder mechanism driven by the runtime's currentEffect. */}
            {mechanism && <ReceiverMechanism id={node.id} kind={mechanism} />}
            {/* Gold marker tile so receiver vs emitter rows read at a glance. */}
            <mesh
              position={[node.position?.[0] ?? 0, 0.01, (node.position?.[2] ?? 0) + 1.2]}
              rotation-x={-Math.PI / 2}
            >
              <planeGeometry args={[0.5, 0.5]} />
              <meshBasicMaterial color={WORLD_PALETTE.accentGold} />
            </mesh>
          </group>
        );
      })}

      {/* --- E14 part 1: resonator echo validation (injection → 20 s echo).
           Part 2: the three resonators form the `PUZ-06-A` chain — baja →
           media → alta opens the placeholder acoustic door; wrong order or
           echo expiry mid-chain soft resets (echoes cancel + sting, no
           damage). Sandbox is levelless → neutral Balanza (no levelIndex). */}
      {TEST_RESONATORS.map((resonator) => (
        <group key={resonator.id}>
          <Pedestal position={[resonator.position?.[0] ?? 0, 0.5, resonator.position?.[2] ?? 0]} />
          <Resonator {...resonator} />
        </group>
      ))}
      <ResonanceChainConductor chainId={CHAIN_ID} order={CHAIN_ORDER} />
      <AcousticDoorPlaceholder chainId={CHAIN_ID} />

      {/* --- E04 phase-1 validation: InstancedMesh under the vision swap. -- */}
      <InstancedPillars />

      {/* --- E04 phase 4: ghost reveal layers (cables/pipes + cone placeholder). */}
      <RevealLayers />
      <GhostInfrastructure />
      <RevealDebugBridge />

      {/* --- E05 part 2: damage volumes, then the SINGLE tick owner. The
           coordinator mounts after the volumes so its per-frame store tick
           reads THIS frame's containment results (mount-order rule, see
           damageVolumeRuntime.ts). -------------------------------------- */}
      {TEST_DAMAGE_VOLUMES.map((volume) => (
        <DamageVolume key={volume.id} {...volume} />
      ))}
      <DamageVolumeCoordinator />

      {/* --- E05 part 4: Calibration Stations, purely from data. ---------- */}
      {TEST_CALIBRATION_STATIONS.map((station) => (
        <CalibrationStation key={station.id} {...station} />
      ))}

      {/* --- Player ---------------------------------------------------------- */}
      <Player position={SPAWN} />
    </>
  );
}
