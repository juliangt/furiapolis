import { useCallback, useEffect, useRef, useState } from 'react';
import type { Object3D } from 'three';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import {
  INTERACTION_STRINGS,
  SPAWN_CONFIG,
  type Band,
  type Vec3,
} from '@/core/config';
import { gameEvents } from '@/core/events';
import {
  useGameStore,
  useSaveStore,
  useSettingsStore,
  useStoryStore,
  useToolStore,
} from '@/core/store';
import {
  activeWatcherIds,
  attemptEmitterDisconnect,
  createEmitterDisconnectState,
  restoreEmitterDisconnectFromLatches,
  validateCoilCorridor,
  type EmitterDisconnectState,
} from '@/core/systems';
import {
  registerInteractable,
  unregisterInteractable,
} from '@/core/systems/interaction';
import { TargetingSystem } from '@/scene/TargetingSystem';
import { AbsorbSystem } from '@/scene/AbsorbSystem';
import { InjectSystem } from '@/scene/InjectSystem';
import { InvertSystem } from '@/scene/InvertSystem';
import { DiscardSystem } from '@/scene/DiscardSystem';
import {
  DamageVolumeCoordinator,
  FrequencyNode,
  LightningRod,
  Player,
  requestTeleport,
  setVargaClip,
  SparkSwarm,
  TriggerVolume,
  Varga,
  WatcherAutomaton,
} from '@/entities';
import {
  LAB_COIL_BANDS,
  LAB_COIL_EMITTERS,
  LAB_CORRIDOR_SEGMENTS,
  LAB_DISCONNECT_STEPS,
  LAB_RODS,
  LAB_STORY_BEATS,
  LAB_STORY_LEVEL_ID,
  PUZ07_C_PUZZLE_ID,
  PUZ07_C_TRIGGER_ID,
  PUZ07_D_PUZZLE_ID,
  VARGA_ID,
  watcherRouteFor,
} from './labRoom.data';

/**
 * VARGA LAB VALIDATION ROOM (E15 part 4, issue #16). `?scene=lab`. Graybox:
 * a coil-stretch corridor (PUZ-07-C) leading to Varga's lab (PUZ-07-D).
 *
 * PUZ-07-C — swarm management on the coil stretch: two ALTA coil emitters
 * (always active) each attract a Spark Swarm (machinery priority), and two
 * armed lightning rods arm safe corridors. The player crosses keeping slot
 * discipline (empty high slots → ignored) or luring swarms into the rods.
 * The corridor ROUTE is data (`labRoom.data.ts` LAB_CORRIDOR_SEGMENTS) and
 * is dev-guard validated against `validateCoilCorridor` on mount + unit
 * tests. Crossing the lab-door trigger latches PUZ-07-C.
 *
 * PUZ-07-D — 3-step emitter disconnection: three interactable relays; the
 * PURE sequencer (`core/systems/emitterDisconnect.ts`) only accepts the
 * next ordered step. Each accepted step (1) latches a namespaced flag via
 * `saveStore.markPuzzleSolved` (persists — RF-087 respawn safety — and
 * announces `puzzle:solved`, which fires Varga's per-step beat through the
 * E09b story conductor) and (2) spawns the SETBACK: Varga activates a
 * Watcher (the matching route mounts — the #10 data-driven spawn API).
 * Pulling a later relay first is rejected without latching. All 3 steps
 * latch PUZ-07-D + Varga's `collapse` finale.
 *
 * Varga NPC (CHR-03, non-combat): no damage volume; his confrontation is
 * scripted through `vargaRuntime` — `talk` on beats, `gesture_reveal` on
 * steps, `collapse` on the finale. Lines are PLACEHOLDER i18n entries
 * (production text arrives with SPEC 10).
 *
 * Story: `useStoryStore.setStoryLevel(LAB_STORY_LEVEL_ID, beats)` — the REAL
 * E09b pipeline (queue, unique latches, RF-094 debounce). In a real level the
 * shared HUD (DOM layer, outside the Canvas) renders the subtitles; this
 * sandbox mounts no HUD, so beats are verified via the `__lab()` event log.
 *
 * Dev bridges: `__teleport(x, z, y?)`, `__lab()` (latches + completed steps
 * + active watchers), `__lever(n)` (drive one relay without aiming),
 * `__fillHigh()` / `__discard()` / `__slots()` (slot-discipline playtests),
 * `__phase()` (clock pin for headless checks).
 */

const SPAWN: Vec3 = [-12, SPAWN_CONFIG.capsuleHeight / 2 + 0.1, 2];
const SPAWN_YAW = Math.PI / 2; // face +X (corridor → lab)

const COLOR_GROUND = '#241f2e';
const COLOR_LAB = '#1c2135';
const COLOR_LAB_FLOOR = '#31405c';
const COLOR_LEVER = '#e8a94f';
const COLOR_LEVER_DONE = '#3fa34d';

const LAB_DOOR_TRIGGER_POS: Vec3 = [-0.5, 1.5, 1.5];
const VARGA_POS: Vec3 = [10, 0, -3];
const SWARM_IDS = ['swarm.n7.lab.1', 'swarm.n7.lab.2'];

const COIL_EMITTER_ID = LAB_COIL_EMITTERS[0].id;

/** Commit a synthetic alta capture into the active slot (dev shortcut). */
function fillHighSample(): boolean {
  const tool = useToolStore.getState();
  const slot = tool.slots[tool.activeSlotIndex];
  if (slot.kind === 'locked') return false;
  tool.commitCaptureToActiveSlot({
    emitterId: COIL_EMITTER_ID,
    sample: { hz: 880, phase: 1, band: 'alta' as Band, sourceId: COIL_EMITTER_ID },
  });
  return true;
}

/** PUZ-07-D relay (graybox pedestal + central interaction registration). */
function DisconnectLever({
  id,
  position,
  done,
  onActivate,
}: {
  id: string;
  position: Vec3;
  done: boolean;
  onActivate: (id: string) => void;
}) {
  // Pulse reveal outline handle (SPEC 03 §3.4 effect ④, issue #121).
  const rootRef = useRef<Object3D | null>(null);

  useEffect(() => {
    registerInteractable({
      id,
      name: INTERACTION_STRINGS.labLever.name,
      action: INTERACTION_STRINGS.labLever.action,
      position,
      // Pulse reveal outline target (issue #121).
      outline: rootRef,
    });
    return () => unregisterInteractable(id);
  }, [id, position]);

  useEffect(() => {
    const off = gameEvents.on('interaction:activated', ({ nodeId }) => {
      if (nodeId === id) onActivate(id);
    });
    return off;
  }, [id, onActivate]);

  const color = done ? COLOR_LEVER_DONE : COLOR_LEVER;
  return (
    <group ref={rootRef} position={position}>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.3, 0.6, 0.3]} position={[0, 0.6, 0]} />
      </RigidBody>
      <mesh position={[0, 0.3, 0]} castShadow>
        <boxGeometry args={[0.6, 0.6, 0.6]} />
        <meshStandardMaterial color={COLOR_LAB} roughness={0.6} metalness={0.3} />
      </mesh>
      <mesh position={[0, 1.05, 0]} castShadow>
        <boxGeometry args={[0.15, 0.7, 0.15]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={done ? 0.9 : 0.3} />
      </mesh>
    </group>
  );
}

export function LabRoom() {
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);

  // PUZ-07-D state: restored from the persistent latches on mount (RF-087 —
  // a death mid-puzzle never re-pulls a paid step or re-spawns its watcher).
  const [disconnect, setDisconnect] = useState<EmitterDisconnectState>(() =>
    restoreEmitterDisconnectFromLatches(
      createEmitterDisconnectState(LAB_DISCONNECT_STEPS),
      useSaveStore.getState().puzzlesSolved,
    ),
  );

  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  // Story: declare this sandbox's beats through the REAL conductor (E09b).
  useEffect(() => {
    useStoryStore.getState().setStoryLevel(LAB_STORY_LEVEL_ID, LAB_STORY_BEATS);
    return () => useStoryStore.getState().setStoryLevel(null, []);
  }, []);

  // PUZ-07-C data dev-guard (unit tests re-check it statically).
  useEffect(() => {
    const result = validateCoilCorridor(LAB_CORRIDOR_SEGMENTS);
    if (!result.ok) console.error('[lab-room] invalid coil corridor:', result.errors);
  }, []);

  // Varga scripted reaction to his own beats (readable as scripted, not combat).
  useEffect(() => {
    const stepBeats = new Set(['beat.n7.lab.paso1', 'beat.n7.lab.paso2', 'beat.n7.lab.paso3']);
    const offStarted = gameEvents.on('story:beat-started', ({ beatId }) => {
      if (stepBeats.has(beatId)) {
        setVargaClip(VARGA_ID, 'gesture_reveal', { once: true });
      } else if (beatId.startsWith('beat.n7.lab.')) {
        setVargaClip(VARGA_ID, 'talk', { once: true });
      }
    });
    const offCompleted = gameEvents.on('story:beat-completed', ({ beatId }) => {
      if (beatId === 'beat.n7.lab.finale') setVargaClip(VARGA_ID, 'collapse', { once: true });
    });
    return () => {
      offStarted();
      offCompleted();
    };
  }, []);

  // PUZ-07-C latch: crossing the lab door closes the coil stretch.
  useEffect(() => {
    const off = gameEvents.on('trigger:entered', ({ id }) => {
      if (id !== PUZ07_C_TRIGGER_ID) return;
      useSaveStore.getState().markPuzzleSolved(PUZ07_C_PUZZLE_ID);
    });
    return off;
  }, []);

  const handleLeverActivate = useCallback((leverId: string) => {
    setDisconnect((prev) => {
      const next = createEmitterDisconnectState(prev.steps);
      next.completed = [...prev.completed];
      const result = attemptEmitterDisconnect(next, leverId);
      if (!result.accepted) {
        console.info(`[lab-room] relay '${leverId}' rejected (${result.reason})`);
        return prev;
      }
      // Latch (persists + announces `puzzle:solved` → per-step Varga beat).
      useSaveStore.getState().markPuzzleSolved(result.latchFlag);
      if (result.finished) useSaveStore.getState().markPuzzleSolved(PUZ07_D_PUZZLE_ID);
      return next;
    });
  }, []);

  // Dev bridges (same pattern as the E12/E14/E15 sandboxes).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    const offs: Array<() => void> = [];
    const labState = () => ({
      latched: [...useSaveStore.getState().puzzlesSolved].filter((id) =>
        id.startsWith('PUZ-07'),
      ),
      completedSteps: disconnect.completed,
      activeWatchers: activeWatcherIds(disconnect),
      storyLevel: LAB_STORY_LEVEL_ID,
    });
    const storyEvents: Array<{ event: string; beatId: string; t: number }> = [];
    const recordStory = (event: string) => (payload: { beatId: string }) =>
      storyEvents.push({ event, beatId: payload.beatId, t: Math.round(performance.now()) });
    offs.push(gameEvents.on('story:beat-started', recordStory('started')));
    offs.push(gameEvents.on('story:beat-completed', recordStory('completed')));
    bridge.__teleport = (x: number, z: number, y?: number) => requestTeleport(x, z, y);
    bridge.__lab = () => ({ ...labState(), storyEvents: [...storyEvents] });
    bridge.__lever = (n: number) => {
      const step = LAB_DISCONNECT_STEPS[n - 1];
      if (step) handleLeverActivate(step.id);
      return labState();
    };
    bridge.__fillHigh = fillHighSample;
    bridge.__discard = () => useToolStore.getState().discardActiveSlot();
    bridge.__slots = () =>
      useToolStore.getState().slots.map((s) =>
        s.kind === 'filled' ? { kind: s.kind, band: s.sample.band } : { kind: s.kind },
      );
    bridge.__phase = (phase?: 'playing' | 'paused') => {
      if (phase) useGameStore.getState().setPhase(phase);
      return useGameStore.getState().phase;
    };
    return () => {
      for (const off of offs) off();
      delete bridge.__teleport;
      delete bridge.__lab;
      delete bridge.__lever;
      delete bridge.__fillHigh;
      delete bridge.__discard;
      delete bridge.__slots;
      delete bridge.__phase;
    };
  }, [disconnect, handleLeverActivate]);

  const activeWatchers = activeWatcherIds(disconnect);

  return (
    <>
      {/* --- Frequency frame systems (absorb → inject loop). --------------- */}
      <TargetingSystem />
      <AbsorbSystem />
      <InjectSystem />
      <InvertSystem />
      <DiscardSystem />
      <DamageVolumeCoordinator />

      {/* --- Shell: corridor (x −14 → −1) + lab room (x 0 → 14). ----------- */}
      <RigidBody type="fixed" colliders={false}>
        {/* Floors */}
        <CuboidCollider args={[8, 0.25, 6]} position={[-7, -0.25, 0]} friction={0.9} />
        <CuboidCollider args={[7, 0.25, 7]} position={[7, -0.25, -6]} friction={0.9} />
        {/* Corridor walls */}
        <CuboidCollider args={[7, 4, 0.5]} position={[-7, 4, 6.5]} />
        <CuboidCollider args={[7, 4, 0.5]} position={[-7, 4, -6.5]} />
        <CuboidCollider args={[0.5, 4, 6]} position={[-14.5, 4, 0]} />
        {/* Lab walls */}
        <CuboidCollider args={[7, 4, 0.5]} position={[7, 4, 1.5]} />
        <CuboidCollider args={[7, 4, 0.5]} position={[7, 4, -13.5]} />
        <CuboidCollider args={[0.5, 4, 7]} position={[14.5, 4, -6]} />
        {/* Doorway wall between corridor and lab (gap at z 1..3) */}
        <CuboidCollider args={[0.5, 4, 11]} position={[-0.5, 4, -6.5]} />
        <CuboidCollider args={[0.5, 4, 3.5]} position={[-0.5, 4, 5]} />
      </RigidBody>
      <mesh position={[-7, -0.5, 0]} receiveShadow rotation-x={-Math.PI / 2}>
        <planeGeometry args={[16, 12]} />
        <meshStandardMaterial color={COLOR_GROUND} roughness={0.7} />
      </mesh>
      <mesh position={[7, -0.5, -6]} receiveShadow rotation-x={-Math.PI / 2}>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial color={COLOR_LAB_FLOOR} roughness={0.6} metalness={0.2} />
      </mesh>

      {/* --- Coil emitters + swarms + rods (PUZ-07-C pressure). ------------ */}
      {LAB_COIL_EMITTERS.map((coil) => (
        <FrequencyNode
          key={coil.id}
          id={coil.id}
          kind="emitter"
          bands={LAB_COIL_BANDS}
          hz={880}
          position={[coil.position[0], 1.2, coil.position[1]]}
        />
      ))}
      {LAB_RODS.map((rod) => (
        <LightningRod
          key={rod.id}
          id={rod.id}
          position={[rod.position[0], 0, rod.position[1]]}
          armed
        />
      ))}
      <SparkSwarm
        id={SWARM_IDS[0]}
        position={[LAB_COIL_EMITTERS[0].position[0], 0, LAB_COIL_EMITTERS[0].position[1]]}
      />
      <SparkSwarm
        id={SWARM_IDS[1]}
        position={[LAB_COIL_EMITTERS[1].position[0], 0, LAB_COIL_EMITTERS[1].position[1]]}
      />

      {/* --- PUZ-07-C latch zone at the lab door (also fires Varga's
             entrada beat via the story conductor). --------------------------- */}
      <TriggerVolume id={PUZ07_C_TRIGGER_ID} position={LAB_DOOR_TRIGGER_POS} size={[2.5, 3, 3]} />

      {/* --- Lab centerpiece: the pulse emitter being disconnected. -------- */}
      <mesh position={[0, 1.5, -6]} castShadow>
        <cylinderGeometry args={[1.2, 1.4, 3, 12]} />
        <meshStandardMaterial
          color={COLOR_LAB}
          roughness={0.5}
          metalness={0.6}
          emissive={COLOR_LEVER}
          emissiveIntensity={activeWatchers.length === LAB_DISCONNECT_STEPS.length ? 0 : 0.35}
        />
      </mesh>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[1.4, 1.5, 1.4]} position={[0, 1.5, -6]} />
      </RigidBody>

      {/* --- PUZ-07-D relays (ordered disconnect + per-step setback). ------ */}
      {LAB_DISCONNECT_STEPS.map((step) => (
        <DisconnectLever
          key={step.id}
          id={step.id}
          position={[step.position[0], 0, step.position[1]]}
          done={disconnect.completed.includes(step.id)}
          onActivate={handleLeverActivate}
        />
      ))}

      {/* --- Setback watchers: mounted ONLY for completed steps (#10 API). - */}
      {activeWatchers.map((watcherId) => {
        const route = watcherRouteFor(watcherId);
        return route ? <WatcherAutomaton key={watcherId} id={watcherId} route={route} /> : null;
      })}

      {/* --- Varga (non-combat NPC, scripted confrontation). --------------- */}
      <Varga id={VARGA_ID} position={VARGA_POS} rotationY={-Math.PI / 2} />

      {/* --- Player ---------------------------------------------------------- */}
      <Player position={SPAWN} yaw={SPAWN_YAW} />
    </>
  );
}
