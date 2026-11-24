import { useEffect, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, MeshStandardMaterial } from 'three';
import { bandColor } from '@/core/config';
import { useSaveStore } from '@/core/store';
import { gameEvents } from '@/core/events';
import { getGameDelta } from '@/core/time';
import { audioEngine } from '@/core/audio';
import { isPressureStable } from '@/core/systems/pressure';
import {
  getFrequencyNode,
  setReceiverBusy,
  setReceiverCurrentEffect,
} from '@/entities';
import { LEVEL_02_BOILERS } from './level-02.data';
import { BoilerPressureRuntime } from './boilerPressureRuntime';

/**
 * PUZ-02-B — 4 boilers with visible gauges, pressure stabilization (SPEC 09
 * §N2, E10 part 3). Composed by `Level02.tsx`; all constants live in
 * `LEVEL_02_BOILERS` (level-02.data.ts); the PURE model lives in
 * `core/systems/pressure.ts`. Same puzzle-layer shape as PUZ-02-A's
 * `PistonClimb` — this component only owns the puzzle layer:
 *
 * - MODEL APPLICATION: each frame every boiler leaks toward ambient and any
 *   delivered receiver effect is consumed: `direction` +1 (NORMAL phase)
 *   pressurizes, −1 (INVERTED phase, RF-013) vents. The receiver frees
 *   immediately after every accepted injection (self-correcting inputs).
 * - IN-SCENE GAUGES (never HUD): each boiler carries a mechanical dial whose
 *   needle rotation maps the live pressure, a painted arc marking the stable
 *   band, a stabilization lamp (bright band-color ↔ dim red) and a steam vent
 *   that puffs while the boiler is OVER the band. All legible from the
 *   walkway each boiler faces; needles are ref-mutated in `useFrame`
 *   (rule 1 — no per-frame React state).
 * - SOLVE: the instant all 4 pressures sit inside the stable band
 *   SIMULTANEOUSLY the puzzle latches (`markPuzzleSolved`) and the gauges pin
 *   mid-band — the leak makes "eventually" impossible without simultaneity.
 * - PERSISTENCE + RESET (RF-087): a solved puzzle ignores resets and restores
 *   pinned gauges on mount; an UNSOLVED one resets every boiler to its
 *   initial pressure on `player:fell` / `harmony:desynced` (a death never
 *   corrupts state, it just restarts the tuning).
 */

/** Needle sweep: pressure 0 → +HALF_SWEEP (left), 1 → −HALF_SWEEP (right). */
const NEEDLE_SWEEP = 4.2;
/** Dial radius + gauge anchor offsets (m). */
const DIAL_RADIUS = 0.42;
const GAUGE_HEIGHT = 1.7;

/** One accepted NORMAL injection: pressurizing blip (rising partials). */
const BOILER_FILL = {
  voices: [
    { type: 'sine' as const, freqHz: 240, glideToHz: 340, gain: 0.45 },
    { type: 'square' as const, freqHz: 480, gain: 0.2 },
  ],
  durationS: 0.2,
  attackS: 0.006,
  releaseS: 0.14,
  filterHz: 1600,
  gain: 0.45,
};

/** One accepted INVERTED injection: venting hiss (falling, darker). */
const BOILER_VENT = {
  voices: [
    { type: 'sawtooth' as const, freqHz: 320, glideToHz: 180, gain: 0.35 },
    { type: 'sine' as const, freqHz: 150, gain: 0.3 },
  ],
  durationS: 0.26,
  attackS: 0.008,
  releaseS: 0.18,
  filterHz: 900,
  gain: 0.5,
};

/** All-4-stable solve chord (bright triad, mechanics bus). */
const BOILER_SOLVE = {
  voices: [
    { type: 'sine' as const, freqHz: 392, gain: 0.4 },
    { type: 'sine' as const, freqHz: 494, gain: 0.35 },
    { type: 'sine' as const, freqHz: 587, gain: 0.35 },
  ],
  durationS: 0.6,
  attackS: 0.01,
  releaseS: 0.45,
  filterHz: 2400,
  gain: 0.55,
};

/** Unit direction vector of a boiler's facing yaw (gauge/receiver side). */
function facingOf(rotationY: number): [number, number] {
  return [Math.sin(rotationY), Math.cos(rotationY)];
}

interface BoilerDressingProps {
  base: readonly [number, number, number];
  rotationY: number;
  radius: number;
  height: number;
  stableMin: number;
  stableMax: number;
  /** Ref callbacks — the parent's frame loop mutates these nodes. */
  needleRef: (node: Group | null) => void;
  lampRef: (node: MeshStandardMaterial | null) => void;
  ventRef: (node: Group | null) => void;
}

/**
 * One boiler: procedural shell + mechanical gauge (dial plate, painted stable
 * band arc, live needle), stabilization lamp and over-pressure steam vent.
 * Pure dressing (no collider — walk-through, like the other puzzle dressing).
 */
function BoilerDressing({
  base,
  rotationY,
  radius,
  height,
  stableMin,
  stableMax,
  needleRef,
  lampRef,
  ventRef,
}: BoilerDressingProps) {
  const accent = bandColor('media');
  const [fx, fz] = facingOf(rotationY);
  // Gauge anchor: on the shell's facing face, at reading height.
  const gaugeX = base[0] + fx * (radius + 0.05);
  const gaugeZ = base[2] + fz * (radius + 0.05);
  // Needle angle per pressure (mirrors the frame-loop math below).
  const angleAt = (p: number) => (0.5 - p) * NEEDLE_SWEEP;
  // Stable band arc geometry: geometry angle = PI/2 + needle angle.
  const aMin = angleAt(stableMin);
  const aMax = angleAt(stableMax);
  const arcStart = Math.PI / 2 + aMax;
  const arcLength = aMin - aMax;

  return (
    <group>
      {/* Shell: dark boiler cylinder + shoulder rings (silhouette family). */}
      <mesh position={[base[0], base[1] + height / 2, base[2]]} castShadow>
        <cylinderGeometry args={[radius, radius, height, 14]} />
        <meshStandardMaterial color="#2a1c10" roughness={0.85} metalness={0.35} />
      </mesh>
      <mesh position={[base[0], base[1] + height - 0.3, base[2]]} castShadow>
        <torusGeometry args={[radius, 0.09, 8, 20]} />
        <meshStandardMaterial color="#3a2a18" roughness={0.8} metalness={0.4} />
      </mesh>
      <mesh position={[base[0], base[1] + height / 2, base[2]]} castShadow>
        <torusGeometry args={[radius, 0.09, 8, 20]} />
        <meshStandardMaterial color="#3a2a18" roughness={0.8} metalness={0.4} />
      </mesh>
      {/* MEDIA accent band at the base (which boiler is which, at a glance). */}
      <mesh position={[base[0], base[1] + 0.25, base[2]]}>
        <torusGeometry args={[radius + 0.02, 0.05, 8, 20]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.5} />
      </mesh>

      {/* Mechanical gauge (dial faces the boiler's `rotationY` direction). */}
      <group position={[gaugeX, base[1] + GAUGE_HEIGHT, gaugeZ]} rotation-y={rotationY}>
        {/* Dial plate. */}
        <mesh>
          <circleGeometry args={[DIAL_RADIUS, 24]} />
          <meshStandardMaterial color="#14100c" roughness={0.6} metalness={0.2} />
        </mesh>
        {/* Full-sweep rim + painted stable band arc (the target zone). */}
        <mesh position={[0, 0, 0.01]}>
          <ringGeometry args={[DIAL_RADIUS - 0.05, DIAL_RADIUS - 0.02, 32]} />
          <meshStandardMaterial color="#5a4632" roughness={0.6} metalness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.02]}>
          <ringGeometry args={[DIAL_RADIUS - 0.16, DIAL_RADIUS - 0.06, 24, 1, arcStart, arcLength]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.8} />
        </mesh>
        {/* Needle: pivots at the dial center, rotation driven per frame. */}
        <group ref={needleRef} rotation={[0, 0, angleAt(0.5)]}>
          <mesh position={[0, DIAL_RADIUS * 0.36, 0.04]}>
            <boxGeometry args={[0.05, DIAL_RADIUS * 0.78, 0.02]} />
            <meshStandardMaterial color="#e8d8b0" emissive="#e8d8b0" emissiveIntensity={0.35} />
          </mesh>
        </group>
        {/* Stabilization lamp above the dial (material mutated per frame). */}
        <mesh position={[0, DIAL_RADIUS + 0.18, 0]}>
          <sphereGeometry args={[0.09, 12, 12]} />
          <meshStandardMaterial ref={lampRef} color="#7a1414" emissive="#ff4444" emissiveIntensity={0.15} />
        </mesh>
      </group>

      {/* Over-pressure steam vent (puffs while above the stable band). */}
      <group
        ref={ventRef}
        visible={false}
        position={[base[0], base[1] + height + 0.5, base[2]]}
      >
        <mesh>
          <coneGeometry args={[0.3, 0.9, 10]} />
          <meshStandardMaterial color="#cfd8dc" emissive="#90a4ae" emissiveIntensity={0.4} transparent opacity={0.55} />
        </mesh>
      </group>
    </group>
  );
}

export function BoilerPressure() {
  const {
    puzzleId,
    receiverIds,
    stableMin,
    stableMax,
    injectStep,
    leakPerSecond,
    maxPressure,
    initialPressures,
    radius,
    height,
    boilers,
  } = LEVEL_02_BOILERS;

  // Puzzle-layer state machine (framework-free, unit-tested): holds pressures,
  // the solved latch and the reset semantics (RF-087).
  const runtimeRef = useRef<BoilerPressureRuntime | null>(null);
  if (runtimeRef.current === null) {
    runtimeRef.current = new BoilerPressureRuntime({
      initial: initialPressures,
      stableMin,
      stableMax,
      injectStep,
      leakPerSecond,
      maxPressure,
    });
  }
  // Per-boiler visual nodes (needle groups, lamp materials, vent groups) —
  // one ref-held registry the dressing children attach into via ref
  // callbacks and the frame loop mutates (rule 1: never per-frame state).
  const nodesRef = useRef<{
    needles: Array<Group | null>;
    lamps: Array<MeshStandardMaterial | null>;
    vents: Array<Group | null>;
  }>({
    needles: boilers.map(() => null),
    lamps: boilers.map(() => null),
    vents: boilers.map(() => null),
  });
  // Over-pressure puff phase (deterministic per-boiler wobble offset).
  const ventPhaseRef = useRef<number[]>(boilers.map((_, i) => i * 1.7));

  // Persistence (RF-087): a solved PUZ-02-B remounts with pinned gauges.
  useEffect(() => {
    if (useSaveStore.getState().puzzlesSolved.includes(puzzleId)) {
      runtimeRef.current?.restoreSolved();
    }
  }, [puzzleId]);

  // Death/respawn reset (RF-087): an UNSOLVED puzzle restarts the tuning; a
  // SOLVED one ignores resets (the latch lives in the save store).
  useEffect(() => {
    const resetUnsolved = () => {
      if (useSaveStore.getState().puzzlesSolved.includes(puzzleId)) return;
      runtimeRef.current?.reset();
      for (const id of receiverIds) {
        setReceiverCurrentEffect(id, null);
        setReceiverBusy(id, false);
      }
    };
    const offFall = gameEvents.on('player:fell', resetUnsolved);
    const offDesync = gameEvents.on('harmony:desynced', resetUnsolved);
    return () => {
      offFall();
      offDesync();
    };
    // Declarative constants — run once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzleId]);

  useFrame((state) => {
    const rt = runtimeRef.current;
    if (!rt) return;
    const dt = getGameDelta();

    if (!rt.isSolved()) {
      // 1) Passive leak toward ambient (every boiler, every frame).
      rt.tick(dt);
      // 2) Consume delivered injections: direction +1 pressurizes, −1 vents
      //    (RF-013 negation happens in InjectSystem — we only see the result).
      for (let i = 0; i < receiverIds.length; i += 1) {
        const effect = getFrequencyNode(receiverIds[i])?.currentEffect ?? null;
        if (!effect) continue;
        const direction = (effect.direction ?? 1) as 1 | -1;
        setReceiverCurrentEffect(receiverIds[i], null);
        setReceiverBusy(receiverIds[i], false);
        audioEngine.playTone(direction === 1 ? BOILER_FILL : BOILER_VENT, 'mechanics');
        // 3) Solve latch: fires when this injection makes all 4 simultaneous.
        if (rt.applyInjection(i, direction)) {
          useSaveStore.getState().markPuzzleSolved(puzzleId);
          audioEngine.playTone(BOILER_SOLVE, 'mechanics');
          console.info(`[level-02] ${puzzleId}: all 4 boilers stabilized simultaneously`);
        }
      }
    }

    // 4) Gauge mechanics (ref mutations only — never per-frame React state).
    const clock = state.clock.elapsedTime;
    for (let i = 0; i < boilers.length; i += 1) {
      const p = rt.getBoilerPressure(i);
      const needle = nodesRef.current.needles[i];
      if (needle) needle.rotation.z = (0.5 - p) * NEEDLE_SWEEP;
      const lamp = nodesRef.current.lamps[i];
      if (lamp) {
        const stable = rt.isBoilerStable(i);
        const target = stable ? 1.2 : 0.15;
        if (lamp.emissiveIntensity !== target) lamp.emissiveIntensity = target;
        const hex = stable ? bandColor('media') : '#ff4444';
        if (lamp.emissive.getHexString() !== hex.slice(1)) {
          lamp.emissive.set(hex);
          lamp.color.set(hex);
        }
      }
      const vent = nodesRef.current.vents[i];
      if (vent) {
        const over = !rt.isSolved() && p > stableMax;
        vent.visible = over;
        if (over) {
          const s = 1 + 0.25 * Math.sin(clock * 6 + ventPhaseRef.current[i]);
          vent.scale.set(s, 1 + 0.2 * Math.sin(clock * 4 + ventPhaseRef.current[i]), s);
        }
      }
    }
  });

  return (
    <>
      {boilers.map((boiler, i) => (
        <BoilerDressing
          key={boiler.key}
          base={boiler.base}
          rotationY={boiler.rotationY}
          radius={radius}
          height={height}
          stableMin={stableMin}
          stableMax={stableMax}
          needleRef={(node) => {
            nodesRef.current.needles[i] = node;
          }}
          lampRef={(node) => {
            nodesRef.current.lamps[i] = node;
          }}
          ventRef={(node) => {
            nodesRef.current.vents[i] = node;
          }}
        />
      ))}

      {/* DEV-only telemetry for headless verification: live pressures. */}
      <DevTelemetry puzzleId={puzzleId} boilers={boilers} runtimeRef={runtimeRef} />
    </>
  );
}

/**
 * DEV-only telemetry (stripped in production): mirrors the boiler pressures
 * into `window.__boilerPressure` once per frame. Renders null; the frame
 * work is gated by `import.meta.env.DEV`.
 */
function DevTelemetry({
  puzzleId,
  boilers,
  runtimeRef,
}: {
  puzzleId: string;
  boilers: typeof LEVEL_02_BOILERS.boilers;
  runtimeRef: RefObject<BoilerPressureRuntime | null>;
}) {
  useFrame(() => {
    if (!import.meta.env.DEV) return;
    const runtime = runtimeRef.current;
    if (!runtime) return;
    const bridge = window as unknown as Record<string, unknown>;
    bridge.__boilerPressure = {
      puzzleId,
      solved: useSaveStore.getState().puzzlesSolved.includes(puzzleId),
      boilers: boilers.map((boiler, i) => ({
        key: boiler.key,
        receiverId: receiverIdsOf(boiler.key),
        pressure: +runtime.getBoilerPressure(i).toFixed(3),
        stable: isPressureStable(
          runtime.getBoilerPressure(i),
          LEVEL_02_BOILERS.stableMin,
          LEVEL_02_BOILERS.stableMax,
        ),
      })),
    };
  });
  return null;
}

/** Key → receiver id lookup for telemetry (mirrors LEVEL_02_BOILERS order). */
function receiverIdsOf(key: string): string {
  const index = LEVEL_02_BOILERS.boilers.findIndex((b) => b.key === key);
  return LEVEL_02_BOILERS.receiverIds[index] ?? '';
}
