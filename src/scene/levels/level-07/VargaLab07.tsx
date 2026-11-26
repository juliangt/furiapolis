import { useCallback, useEffect, useRef, useState } from 'react';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { BlenderAsset } from '@/assets-pipeline/BlenderAsset';
import { INTERACTION_STRINGS, type Vec3 } from '@/core/config';
import { gameEvents } from '@/core/events';
import type { Object3D } from 'three';
import { useSaveStore, useStoryStore } from '@/core/store';
import {
  activeWatcherIds,
  attemptEmitterDisconnect,
  createEmitterDisconnectState,
  restoreEmitterDisconnectFromLatches,
  validateCoilCorridor,
  type EmitterDisconnectState,
} from '@/core/systems';
import { registerInteractable, unregisterInteractable } from '@/core/systems/interaction';
import { FrequencyNode, LightningRod, setVargaClip, SparkSwarm, Varga, WatcherAutomaton } from '@/entities';
import {
  LEVEL_07_COIL_BANDS,
  LEVEL_07_COIL_EMITTERS,
  LEVEL_07_CORRIDOR_SEGMENTS,
  LEVEL_07_DISCONNECT_STEPS,
  LEVEL_07_RODS,
  LEVEL_07_STORY_BEATS,
  LEVEL_07_SWARMS,
  PUZ07_D_PUZZLE_ID,
  PULSE_EMITTER_POS,
  STORY_LEVEL_ID,
  VARGA_ID,
  VARGA_POS,
  watcherRouteFor,
} from './level-07.data';

/**
 * PUZ-07-C COIL CORRIDOR + PUZ-07-D VARGA'S LAB (E15 part 6, issue #16).
 *
 * PUZ-07-C — swarm management on the coil stretch (top platform): two ALTA
 * coil emitters (always active) each hold a Spark Swarm (machinery
 * priority), two armed lightning rods are contact traps across the route
 * (RF-064 — bait a hunting swarm across one to clear it), and two more
 * swarms wander the corridor mouth (SPEC: Enjambre ×4). The player
 * crosses keeping slot discipline (empty high slots → ignored) or luring
 * swarms over a rod. The corridor ROUTE is data (`level-07.data.ts`) and
 * is dev-guard validated against `validateCoilCorridor` on mount. Crossing
 * the lab-door trigger (Level07's trigger map) latches PUZ-07-C and fires
 * Varga's entrada beat.
 *
 * PUZ-07-D — 3-step emitter disconnection: three interactable relays; the
 * PURE sequencer (`core/systems/emitterDisconnect.ts`) only accepts the
 * next ordered step. Each accepted step (1) latches a namespaced flag via
 * `saveStore.markPuzzleSolved` (persists — RF-087 respawn safety — and
 * announces `puzzle:solved`, which fires Varga's per-step beat through the
 * E09b story conductor) and (2) spawns the SETBACK: Varga activates a
 * Watcher (the matching route mounts — the #10 data-driven spawn API).
 * Pulling a later relay first is rejected without latching. All 3 steps
 * latch PUZ-07-D + Varga's `collapse` finale (Válvula #7 arms on it).
 *
 * Varga NPC (CHR-03, non-combat): no damage volume; his confrontation is
 * scripted through `vargaRuntime` — `talk` on beats, `gesture_reveal` on
 * steps, `collapse` on the finale. Lines are PLACEHOLDER i18n entries
 * (production text arrives with SPEC 10).
 */

const COLOR_LAB = '#1c2135';
const COLOR_LEVER = '#e8a94f';
const COLOR_LEVER_DONE = '#3fa34d';

/** PUZ-07-D relay (pedestal + central interaction registration). */
function DisconnectRelay({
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

export function VargaLab07() {
  // PUZ-07-D state: restored from the persistent latches on mount (RF-087 —
  // a death mid-puzzle never re-pulls a paid step or re-spawns its watcher).
  const [disconnect, setDisconnect] = useState<EmitterDisconnectState>(() =>
    restoreEmitterDisconnectFromLatches(
      createEmitterDisconnectState(LEVEL_07_DISCONNECT_STEPS),
      useSaveStore.getState().puzzlesSolved,
    ),
  );

  // Story: declare the level's beats through the REAL conductor (E09b).
  useEffect(() => {
    useStoryStore.getState().setStoryLevel(STORY_LEVEL_ID, LEVEL_07_STORY_BEATS);
    return () => useStoryStore.getState().setStoryLevel(null, []);
  }, []);

  // PUZ-07-C data dev-guard (unit tests re-check it statically).
  useEffect(() => {
    const result = validateCoilCorridor(LEVEL_07_CORRIDOR_SEGMENTS);
    if (!result.ok) console.error('[level-07] invalid coil corridor:', result.errors);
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

  // Mirror for the event handler: React may defer/re-run `setState` updaters
  // during render (StrictMode double-invocation), so the bus/persistence
  // side effects MUST NOT live inside the updater (review: the deferred
  // render-phase store write was dropped by React — the PUZ-07-D step-1
  // `puzzle:solved` announce never fired and Varga's paso1 beat was missed,
  // issue #16 integration pass). The handler computes against the mirror
  // and commits state + side effects synchronously, outside render.
  const disconnectRef = useRef(disconnect);
  useEffect(() => {
    disconnectRef.current = disconnect;
  }, [disconnect]);

  const handleRelayActivate = useCallback((relayId: string) => {
    const next = createEmitterDisconnectState(disconnectRef.current.steps);
    next.completed = [...disconnectRef.current.completed];
    const result = attemptEmitterDisconnect(next, relayId);
    if (!result.accepted) {
      console.info(`[level-07] relay '${relayId}' rejected (${result.reason})`);
      return;
    }
    disconnectRef.current = next;
    setDisconnect(next);
    // Latch (persists + announces `puzzle:solved` → per-step Varga beat).
    useSaveStore.getState().markPuzzleSolved(result.latchFlag);
    if (result.finished) useSaveStore.getState().markPuzzleSolved(PUZ07_D_PUZZLE_ID);
  }, []);

  const activeWatchers = activeWatcherIds(disconnect);

  return (
    <>
      {/* --- PUZ-07-C: coil emitters + rods + the 4 Enjambres. ------------- */}
      {LEVEL_07_COIL_EMITTERS.map((coil) => (
        <FrequencyNode
          key={coil.id}
          id={coil.id}
          kind="emitter"
          bands={LEVEL_07_COIL_BANDS}
          hz={880}
          position={[coil.position[0], 31.8 + 1.2, coil.position[1]]}
        />
      ))}
      {LEVEL_07_RODS.map((rod) => (
        <LightningRod
          key={rod.id}
          id={rod.id}
          position={[rod.position[0], 31.8, rod.position[1]]}
          armed
        />
      ))}
      {LEVEL_07_SWARMS.map((id, i) => {
        const anchor =
          i < LEVEL_07_COIL_EMITTERS.length
            ? LEVEL_07_COIL_EMITTERS[i].position
            : i === 2
              ? ([39, 2.5] as [number, number])
              : ([37.5, -2.5] as [number, number]);
        return <SparkSwarm key={id} id={id} position={[anchor[0], 31.8, anchor[1]]} />;
      })}

      {/* --- Lab centerpiece: the pulse emitter being disconnected. -------- */}
      <BlenderAsset
        asset="prop.n7.pulse-emitter"
        position={PULSE_EMITTER_POS}
        rotation-y={Math.PI}
        mergeStaticExcept={[]}
      />
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[1.4, 1.5, 1.4]} position={[PULSE_EMITTER_POS[0], 31.8 + 1.5, PULSE_EMITTER_POS[2]]} />
      </RigidBody>
      <mesh position={[PULSE_EMITTER_POS[0], 31.8 + 3.2, PULSE_EMITTER_POS[2]]}>
        <sphereGeometry args={[0.35, 12, 12]} />
        <meshStandardMaterial
          color={COLOR_LEVER}
          emissive={COLOR_LEVER}
          emissiveIntensity={activeWatchers.length === LEVEL_07_DISCONNECT_STEPS.length ? 0.15 : 1.2}
        />
      </mesh>

      {/* --- PUZ-07-D relays (ordered disconnect + per-step setback). ------ */}
      {LEVEL_07_DISCONNECT_STEPS.map((step) => (
        <DisconnectRelay
          key={step.id}
          id={step.id}
          position={[step.position[0], 31.8, step.position[1]]}
          done={disconnect.completed.includes(step.id)}
          onActivate={handleRelayActivate}
        />
      ))}

      {/* --- Setback watchers: mounted ONLY for completed steps (#10 API). - */}
      {activeWatchers.map((watcherId) => {
        const route = watcherRouteFor(watcherId);
        return route ? <WatcherAutomaton key={watcherId} id={watcherId} route={route} /> : null;
      })}

      {/* --- Varga (non-combat NPC, scripted confrontation). ---------------- */}
      <Varga id={VARGA_ID} position={VARGA_POS} rotationY={Math.PI} />
    </>
  );
}
