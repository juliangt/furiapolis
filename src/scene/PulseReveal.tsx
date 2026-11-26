import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Outline } from '@react-three/postprocessing';
import type { OutlineEffect } from 'postprocessing';
import type { Object3D } from 'three';
import { FREQUENCY_CONFIG, WORLD_PALETTE } from '@/core/config';
import { gameEvents } from '@/core/events';
import { getInteractables } from '@/core/systems/interaction';
import {
  getPulseRevealIntensity,
  getRevealedIds,
  notifyPulseReveal,
  resetPulseReveal,
  tickPulseReveal,
} from '@/core/systems/pulseReveal';
import { getGameDelta } from '@/core/time';

/**
 * Pulse reveal renderer (SPEC 03 §3.4 effect ④, issue #121) — the OUTLINE
 * half of the feature; the timing math lives in the pure runtime
 * (`core/systems/pulseReveal.ts`).
 *
 * Mounted ONCE inside the EffectComposer (PostFX). The library's
 * selection-based `OutlineEffect` outlines the registered outline handles of
 * the interactables the last pulse hit:
 *
 * - On `pulse:released` the pure `notifyPulseReveal` selects the interaction
 *   registry candidates within the radius (SAME registry as the prompts —
 *   what gets outlined is exactly what is interactable).
 * - Per frame, the GAME delta (RF-137) advances the reveal windows and the
 *   selection is rebuilt imperatively from the live intensities: outline
 *   strength tracks the fade (full for `PULSE_CONFIG.revealDuration`, then a
 *   linear tail). Zero React state touched per frame (AGENTS.md rule 1).
 *
 * Candidates without an outline handle (visual not wired yet) are outlined
 * by nothing — the runtime tolerates it.
 */

/** Outline stroke color — the single chromatic source's accent gold. */
const OUTLINE_COLOR = WORLD_PALETTE.accentGold;
/** Outline strength at full intensity (the fade scales it linearly). */
const BASE_EDGE_STRENGTH = 4;

/** Collect the outline handles revealed this frame (driver-side assembly). */
function collectRevealedObjects(ids: readonly string[]): {
  objects: Object3D[];
  maxIntensity: number;
} {
  if (ids.length === 0) return { objects: [], maxIntensity: 0 };
  const intensityById = new Map(ids.map((id) => [id, getPulseRevealIntensity(id)]));
  const objects: Object3D[] = [];
  let maxIntensity = 0;
  for (const candidate of getInteractables()) {
    const intensity = intensityById.get(candidate.id);
    if (intensity === undefined || intensity <= 0) continue;
    maxIntensity = Math.max(maxIntensity, intensity);
    const object = candidate.outline?.current;
    if (object) objects.push(object as Object3D);
  }
  return { objects, maxIntensity };
}

export function PulseRevealOutline() {
  const effectRef = useRef<OutlineEffect | null>(null);
  const revealDuration = FREQUENCY_CONFIG.pulse.revealDuration;
  const revealFade = FREQUENCY_CONFIG.pulse.revealFade;

  // Latch pulse releases into the pure runtime (event rate, never frame rate).
  useEffect(
    () =>
      gameEvents.on('pulse:released', ({ origin, radius }) => {
        notifyPulseReveal(origin, radius, getInteractables());
      }),
    [],
  );

  // Level teardown / hot reload safety: drop any in-flight reveal windows.
  useEffect(
    () => () => {
      resetPulseReveal();
      effectRef.current?.selection.clear();
    },
    [],
  );

  useFrame(() => {
    const effect = effectRef.current;
    if (!effect) return;
    // Game delta: 0 while paused/hidden — the reveal window freezes with the
    // simulation, exactly like every other pulse effect.
    tickPulseReveal(getGameDelta(), revealDuration, revealFade);
    const { objects, maxIntensity } = collectRevealedObjects(getRevealedIds());
    if (objects.length === 0) {
      effect.selection.clear();
    } else {
      effect.selection.set(objects);
    }
    effect.edgeStrength = BASE_EDGE_STRENGTH * maxIntensity;
  });

  return (
    <Outline
      ref={effectRef}
      selection={[]}
      visibleEdgeColor={OUTLINE_COLOR}
      hiddenEdgeColor={OUTLINE_COLOR}
      edgeStrength={0}
      blur={false}
      xRay
    />
  );
}
