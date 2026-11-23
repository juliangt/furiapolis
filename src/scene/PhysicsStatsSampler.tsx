import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useRapier } from '@react-three/rapier';
import { useDebugStore } from '@/core/store';
import { TimeWindowAverage } from './frameTimeStats';
import {
  countPhysicsWorld,
  installPhysicsBudgetProbe,
  physicsBudgetProbe,
  physicsBudgetSample,
} from './physicsBudget';

/**
 * Muestreador del presupuesto de física (E07c parte 7 / SPEC 13 §13).
 *
 * Dev-only, vive DENTRO de <Physics> (necesita `useRapier`). Una vez montado:
 *  - instala los envoltorios de medición sobre `world.step` / `world.castRay`
 *    (ver scene/physicsBudget.ts) y
 *  - cada ~0,5 s cuenta colliders/cuerpos cinemáticos, promedia el tiempo de
 *    paso de Rapier y los raycasts por frame, actualiza la instantánea
 *    module-level y la publica en `debugStore` para el DebugPanel.
 * No hay React state por frame: todo va a refs/mutables (regla 1 de AGENTS.md).
 */
const SAMPLE_WINDOW_S = 0.5;
/** Rolling horizon for the step-time average shown in the panel (~1 s). */
const STEP_TIME_WINDOW_S = 1;

export function PhysicsStatsSampler() {
  const { world } = useRapier();
  const reportPhysicsStats = useDebugStore((state) => state.reportPhysicsStats);
  const accumulator = useRef({ frames: 0, elapsed: 0 });
  const stepTimeAverage = useRef(new TimeWindowAverage(STEP_TIME_WINDOW_S));
  const stepClock = useRef(0);

  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    return installPhysicsBudgetProbe(world);
  }, [world]);

  useFrame((_, delta) => {
    if (!import.meta.env.DEV) return;
    const acc = accumulator.current;
    acc.frames += 1;
    acc.elapsed += delta;
    stepClock.current += delta;
    if (acc.elapsed < SAMPLE_WINDOW_S) return;

    const counts = countPhysicsWorld(world);
    const probe = physicsBudgetProbe;
    const stepMs = probe.steps > 0 ? probe.stepMsSum / probe.steps : 0;
    stepTimeAverage.current.push(stepMs, stepClock.current);
    const sample = {
      ...counts,
      physicsMs: Number(stepTimeAverage.current.average.toFixed(2)),
      raycastsPerFrame: Number((probe.raycasts / acc.frames).toFixed(1)),
    };
    Object.assign(physicsBudgetSample, sample);
    reportPhysicsStats(sample);
    probe.reset();
    acc.frames = 0;
    acc.elapsed = 0;
  });

  return null;
}
