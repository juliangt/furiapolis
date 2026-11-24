import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { MeshStandardMaterial } from 'three';
import { bandColor } from '@/core/config';
import { useSaveStore } from '@/core/store';
import { gameEvents } from '@/core/events';
import { getGameDelta } from '@/core/time';
import { audioEngine } from '@/core/audio';
import {
  engageValveSequence,
  idleValveSequence,
  operateValveStation,
  tickValveSequence,
  type ValveSequenceConfig,
  type ValveSequenceState,
} from '@/core/systems';
import { getFrequencyNode, setReceiverBusy, setReceiverCurrentEffect } from '@/entities';
import { BlenderAsset } from '@/assets-pipeline';
import { LEVEL_04_PUZZLE_B } from './level-04.data';

/**
 * PUZ-04-B — the VALVE CROSSING (SPEC 09 §N4, E12 part 5 / issue #13).
 * Composed by `Level04`; all constants live in `LEVEL_04_PUZZLE_B` and the
 * PURE model lives in `core/systems/valveSequence.ts` (unit-tested). Three
 * valve stations under the tank hall's south pressure-pipe run: step on the
 * engagement plate (`tv.n4.cruce`) to start the run — nothing times before
 * the player commits — then inject MEDIA at each station IN ORDER (1→2→3,
 * plates + plate signs read the order).
 *
 * - KIND FAILURE (SPEC 09 §N4): a WRONG station or a LATE one (30 s window
 *   per step) fires the alarm — red lamp blink + dissonant chord — and does
 *   a PARTIAL reset (the first completed step survives, `keepStepsOnFailure`).
 *   NEVER death: no damage path, no `player:fell`, no checkpoint reset — the
 *   player just re-engages from the kept step. The plate sign says it.
 * - RF-087 persistence: the solve latches in the save registry (idempotent);
 *   sequence progress NEVER persists (remount/death resets to idle).
 * - Zero React state (rule 1): sequence state + alarm countdown are refs on
 *   the game clock (RF-137 — pauses freeze them); solve writes are
 *   event-driven (injection rate, never frame rate).
 *
 * Dev bridges (DEV-only): `__n4Valve()` reads the live state, `__n4ValveEngage()`
 * force-starts a run and `__n4ValveOperate(id)` performs the SAME write the
 * accepted-injection pipeline does — the crossing is drivable headlessly.
 */

/** Wrong/late failure: dissonant alarm burst (mechanics bus, PUZ-02-C kin). */
const ALARM_TONE = {
  voices: [
    { type: 'square' as const, freqHz: 392, gain: 0.3 },
    { type: 'square' as const, freqHz: 466, gain: 0.25 },
    { type: 'sawtooth' as const, freqHz: 98, gain: 0.35 },
  ],
  durationS: 0.9,
  attackS: 0.01,
  releaseS: 0.6,
  filterHz: 1800,
  gain: 0.55,
};

/** Correct step: short bright blip (rising pair — progress, not resolution). */
const STEP_TONE = {
  voices: [
    { type: 'sine' as const, freqHz: 330, gain: 0.35 },
    { type: 'sine' as const, freqHz: 440, gain: 0.3 },
  ],
  durationS: 0.35,
  attackS: 0.01,
  releaseS: 0.25,
  filterHz: 2400,
  gain: 0.5,
};

/** Solve: resolving chord (bright major triad, mechanics bus). */
const SOLVE_TONE = {
  voices: [
    { type: 'sine' as const, freqHz: 330, gain: 0.4 },
    { type: 'sine' as const, freqHz: 415, gain: 0.35 },
    { type: 'sine' as const, freqHz: 660, gain: 0.3 },
  ],
  durationS: 0.7,
  attackS: 0.01,
  releaseS: 0.55,
  filterHz: 2600,
  gain: 0.55,
};

/** Seconds the alarm lamp stays blinking after a failure (legible, not annoying). */
const ALARM_BLINK_S = 3;

/** Station lamp colors (steady states; the blink writes emissive directly). */
const LAMP_OFF = { color: '#4a3a18', emissive: '#c8a23a', intensity: 0.12 };

const CONFIG: ValveSequenceConfig = {
  stations: LEVEL_04_PUZZLE_B.stations.map((station) => station.id),
  stepWindowS: LEVEL_04_PUZZLE_B.stepWindowS,
  keepStepsOnFailure: LEVEL_04_PUZZLE_B.keepStepsOnFailure,
};

const { puzzleId, stations, engageTrigger, alarmLampPosition, band } = LEVEL_04_PUZZLE_B;

export function ValveCrossing() {
  // Pure-rule state + alarm countdown (game-clock, ref only).
  const seqRef = useRef<ValveSequenceState>(idleValveSequence(CONFIG));
  const alarmRef = useRef(0);
  // Visual nodes (station lamp materials + junction alarm lamp material).
  const lampsRef = useRef<Array<MeshStandardMaterial | null>>([null, null, null]);
  const alarmLampRef = useRef<MeshStandardMaterial | null>(null);

  const isSolved = () => useSaveStore.getState().puzzlesSolved.includes(puzzleId);

  // RF-087: a solved crossing remounts solved (steady band lamps, receivers
  // stay locked). No sequence state to restore (progress never persists).
  useEffect(() => {
    if (isSolved()) seqRef.current = { ...idleValveSequence(CONFIG), nextIndex: CONFIG.stations.length };
  }, []);

  // Engagement plate: starts (or resumes after a partial reset) the run.
  useEffect(() => {
    return gameEvents.on('trigger:entered', ({ id }) => {
      if (id !== engageTrigger.id || isSolved()) return;
      seqRef.current = engageValveSequence(seqRef.current, CONFIG);
      audioEngine.playTone(STEP_TONE, 'mechanics');
      console.info(
        `[level-04] ${puzzleId}: run engaged at station ${seqRef.current.nextIndex + 1} — ${CONFIG.stepWindowS} s per step`,
      );
    });
  }, []);

  const applyFailure = () => {
    alarmRef.current = ALARM_BLINK_S;
    audioEngine.playTone(ALARM_TONE, 'mechanics');
    // Fresh start on re-engage: a pending effect that survived the failure
    // must not count as an operation of the next run.
    for (const station of stations) setReceiverCurrentEffect(station.id, null);
    console.info(
      `[level-04] ${puzzleId}: kind failure — partial reset to station ${seqRef.current.nextIndex + 1} (no damage, no death)`,
    );
  };

  useFrame((state) => {
    const dt = getGameDelta();
    const rt = seqRef.current;
    const solved = isSolved();

    // Receiver busy gate (§7 case 2): stations accept injections ONLY while
    // a run is live — the puzzle cannot be solved "before engaging", and a
    // solved crossing stays inert.
    for (const station of stations) {
      const node = getFrequencyNode(station.id);
      const shouldLock = solved || !rt.running;
      if (node && node.busy !== shouldLock) setReceiverBusy(station.id, shouldLock);
    }

    // 1) Window advance on the game clock (RF-137). Expiry = LATE operation
    //    → the same kind failure as a wrong station (never a death path).
    if (rt.running) {
      const ticked = tickValveSequence(rt, CONFIG, dt);
      seqRef.current = ticked.state;
      if (ticked.event === 'fail') applyFailure();
    }

    // 2) Consume injections at any station while the run is live.
    if (seqRef.current.running) {
      for (const station of stations) {
        const node = getFrequencyNode(station.id);
        if (node?.currentEffect) {
          setReceiverCurrentEffect(station.id, null);
          const operated = operateValveStation(seqRef.current, CONFIG, station.id);
          seqRef.current = operated.state;
          if (operated.event === 'step') {
            audioEngine.playTone(STEP_TONE, 'mechanics');
            console.info(`[level-04] ${puzzleId}: station ${station.id} accepted — next window fresh`);
          } else if (operated.event === 'solve') {
            useSaveStore.getState().markPuzzleSolved(puzzleId);
            audioEngine.playTone(SOLVE_TONE, 'mechanics');
            console.info(`[level-04] ${puzzleId}: crossing solved — flow redirected, lower level stays dry`);
          } else {
            applyFailure();
          }
          break; // one operation per frame (stations are far apart)
        }
      }
    }

    // 3) Lamp mechanics (ref mutations only — never per-frame React state):
    //    station lamps — off while idle, amber BLINK on the EXPECTED station,
    //    steady band color on completed ones; junction alarm lamp — fast red
    //    blink during the failure window, band color steady once solved.
    const solvedFinal = isSolved();
    const blinkOn = Math.floor(state.clock.elapsedTime * 3) % 2 === 0;
    for (const [index, lamp] of lampsRef.current.entries()) {
      if (!lamp) continue;
      const hex = bandColor(band);
      if (solvedFinal || index < seqRef.current.nextIndex) {
        if (lamp.emissive.getHexString() !== hex.slice(1)) {
          lamp.emissive.set(hex);
          lamp.color.set(hex);
        }
        lamp.emissiveIntensity = 1.1;
      } else if (seqRef.current.running && index === seqRef.current.nextIndex) {
        lamp.emissive.set('#c8a23a');
        lamp.color.set('#4a3a18');
        lamp.emissiveIntensity = blinkOn ? 1.6 : 0.2;
      } else if (lamp.emissiveIntensity !== LAMP_OFF.intensity) {
        lamp.color.set(LAMP_OFF.color);
        lamp.emissive.set(LAMP_OFF.emissive);
        lamp.emissiveIntensity = LAMP_OFF.intensity;
      }
    }
    const alarm = alarmLampRef.current;
    if (alarm) {
      if (solvedFinal) {
        const hex = bandColor(band);
        if (alarm.emissive.getHexString() !== hex.slice(1)) {
          alarm.emissive.set(hex);
          alarm.color.set(hex);
        }
        alarm.emissiveIntensity = 1.2;
      } else if (alarmRef.current > 0) {
        alarmRef.current = Math.max(0, alarmRef.current - dt);
        alarm.emissive.set('#ff4444');
        alarm.color.set('#7a1414');
        alarm.emissiveIntensity = Math.floor(state.clock.elapsedTime * 6) % 2 === 0 ? 2.4 : 0.2;
      } else if (alarm.emissiveIntensity !== 0.15) {
        alarm.color.set('#7a1414');
        alarm.emissive.set('#ff4444');
        alarm.emissiveIntensity = 0.15;
      }
    }
  });

  // Dev bridges (same pattern as Puzzle04A).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    bridge.__n4Valve = () => {
      const rt = seqRef.current;
      return {
        running: rt.running,
        nextIndex: rt.nextIndex,
        windowS: rt.windowS,
        solved: isSolved(),
      };
    };
    bridge.__n4ValveEngage = () => {
      seqRef.current = engageValveSequence(seqRef.current, CONFIG);
      return seqRef.current;
    };
    // Performs the SAME write the accepted-injection pipeline does
    // (setReceiverCurrentEffect) so the crossing is drivable headlessly.
    bridge.__n4ValveOperate = (stationId: string) => {
      setReceiverCurrentEffect(stationId, { direction: 1 });
    };
    return () => {
      delete bridge.__n4Valve;
      delete bridge.__n4ValveEngage;
      delete bridge.__n4ValveOperate;
    };
  }, []);

  return (
    <>
      {/* Valve stations: PROP-N4-03 hydraulic control panel (the 3 handwheels
          read as the puzzle's receptors) on its pedestal + status lamp. The
          group faces the lane approach (west, where the run is engaged); the
          receivers, lamp material wiring and the run loop are untouched. */}
      {stations.map((station, index) => (
        <group key={station.id} position={station.position} rotation-y={-Math.PI / 2}>
          <BlenderAsset asset="prop.n4.hydraulic-panel" position={[0, -1.1, 0]} />
          <mesh position={[0, -1.1, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.6, 0.3, 1.6]} />
            <meshStandardMaterial color="#3a3f47" roughness={0.6} metalness={0.5} />
          </mesh>
          {/* Status lamp (material mutated per frame by the run loop). */}
          <mesh position={[0, 0.55, 0.55]}>
            <sphereGeometry args={[0.12, 12, 12]} />
            <meshStandardMaterial
              ref={(material) => {
                lampsRef.current[index] = material;
              }}
              color={LAMP_OFF.color}
              emissive={LAMP_OFF.emissive}
              emissiveIntensity={LAMP_OFF.intensity}
            />
          </mesh>
        </group>
      ))}
      {/* Junction master alarm lamp over the pipe run (center of the lane). */}
      <mesh position={alarmLampPosition}>
        <sphereGeometry args={[0.18, 12, 12]} />
        <meshStandardMaterial
          ref={alarmLampRef}
          color="#7a1414"
          emissive="#ff4444"
          emissiveIntensity={0.15}
        />
      </mesh>
    </>
  );
}
