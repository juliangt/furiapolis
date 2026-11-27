import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, MathUtils, type Object3D } from 'three';
import type { MeshStandardMaterial } from 'three';
import type { ThreeElements } from '@react-three/fiber';
import { BlenderAsset, type NamedNodeMap } from '@/assets-pipeline';
import { SPECIAL_SAMPLE_COLOR, bandColor } from '@/core/config';
import { classifyBand } from '@/core/systems/frequency';
import { useToolStore } from '@/core/store';
import { frequencyNodeRegistry } from '@/entities/frequencyNodeRuntime';
import { getGameDelta } from '@/core/time';
import {
  ACTIVE_FLAG_ROTATION_Z,
  INDICATOR_DAMP_LAMBDA,
  indicatorTargetRotations,
} from './diapasonIndicatorMath';

/** Nodes this component animates, resolved from the .glb named nodes. */
const INDICATOR_NODES = ['IndicatorSlot0', 'IndicatorSlot1', 'IndicatorSlot2'] as const;

/** Issue #195: prong vibration amplitude (m) during channeling/charge. */
const VIBRATION_AMPLITUDE_M = 0.006;
/** Issue #195: vibration frequency (Hz). */
const VIBRATION_HZ = 42;
/** Issue #195: emissive glow intensity of the prongs/core while active. */
const GLOW_INTENSITY = 1.6;
/** Issue #195: Resonance Pulse charge glow (WORLD_PALETTE.accentGold). */
const PULSE_GLOW_HEX = '#d8a94e';

/**
 * Mounting helper for Kael's tool (asset `tool.diapason`, CHR-02).
 *
 * Renders the .glb via `BlenderAsset` and rotates the `IndicatorSlot0..2`
 * windows toward the active slot from `toolStore` — everything in `useFrame`
 * mutating three.js objects directly (AGENTS.md rule 1: no React state per
 * frame; the store read is a subscription, not a render driver).
 *
 * Issue #195 adds the physical feedback the verbs lacked:
 * - the prongs/core GLOW with the active slot's band color while a channel
 *   (absorb), cast (inject) or pulse charge is in flight — data from
 *   `toolStore.capture` / `injectCast` / `pulseCharge`, never React state;
 * - the tool VIBRATES (tiny high-frequency positional jitter) while tuning,
 *   the diacritic "tuning fork doing work" read.
 *
 * Placement: the asset is authored to mount on Kael's `ForkMount` anchor
 * (+Y toward the hand, origin at bracelet center) — the parent positions
 * this component there.
 */
export function DiapasonTool(props: ThreeElements['group']) {
  const activeSlotIndex = useToolStore((s) => s.activeSlotIndex);
  const groupRef = useRef<Object3D>(null);
  const nodesRef = useRef<NamedNodeMap>({});
  // Targets live in a ref (mutated per slot change, applied per frame).
  const targetsRef = useRef<number[]>(indicatorTargetRotations(activeSlotIndex));
  // Materials captured once from the merged glb meshes + their BASE emissive
  // (restored when idle so the prop looks unchanged outside actions).
  const materialsRef = useRef<Array<{ material: MeshStandardMaterial; baseColor: Color; baseIntensity: number }>>([]);
  const glowColorRef = useRef(new Color(SPECIAL_SAMPLE_COLOR));
  const vibrationPhaseRef = useRef(0);

  useEffect(() => {
    targetsRef.current = indicatorTargetRotations(activeSlotIndex);
  }, [activeSlotIndex]);

  const captureMaterials = (nodes: NamedNodeMap) => {
    materialsRef.current = [];
    for (const key of Object.keys(nodes)) {
      const node = nodes[key];
      node?.traverse((child) => {
        const mesh = child as Object3D & { material?: MeshStandardMaterial };
        const material = mesh.material as MeshStandardMaterial | undefined;
        if (material && 'emissive' in material && !materialsRef.current.some((e) => e.material === material)) {
          materialsRef.current.push({
            material,
            baseColor: material.emissive.clone(),
            baseIntensity: material.emissiveIntensity,
          });
        }
      });
    }
  };

  useFrame(() => {
    // Issue #187: indicator damping runs on the SIMULATION clock — frozen
    // (0) while paused, clamped to 0.1 s on tab refocus.
    const delta = getGameDelta();
    if (delta === 0) return;
    const nodes = nodesRef.current;
    if (nodes && Object.keys(nodes).length > 0) {
      INDICATOR_NODES.forEach((name, i) => {
        const node: Object3D | undefined = nodes[name];
        if (!node) return;
        node.rotation.z = MathUtils.damp(
          node.rotation.z,
          targetsRef.current[i],
          INDICATOR_DAMP_LAMBDA,
          delta,
        );
      });
      const flag = nodes['ActiveSlotFlag'];
      if (flag) {
        flag.rotation.z = MathUtils.damp(
          flag.rotation.z,
          ACTIVE_FLAG_ROTATION_Z,
          INDICATOR_DAMP_LAMBDA,
          delta,
        );
      }
    }

    // --- Issue #195: glow + vibration while a verb is in flight ----------
    const tool = useToolStore.getState();
    const capture = tool.capture;
    const inject = tool.injectCast;
    const charge = tool.pulseCharge;
    let glowHex: string | null = null;
    let active = false;
    let progress = 0;
    if (capture.active) {
      active = true;
      progress = capture.progress;
      const emitter = capture.sourceId ? frequencyNodeRegistry.get(capture.sourceId) : undefined;
      const band = emitter && emitter.kind === 'emitter' ? classifyBand(emitter.hz) : null;
      glowHex = band ? bandColor(band) : SPECIAL_SAMPLE_COLOR;
    } else if (inject.active) {
      active = true;
      progress = inject.progress;
      const slot = tool.slots[tool.activeSlotIndex];
      const band = slot.kind === 'filled' ? slot.sample.band : null;
      glowHex = band ? bandColor(band) : SPECIAL_SAMPLE_COLOR;
    } else if (charge.active) {
      // Resonance Pulse charge: the accent gold (single chromatic source).
      active = true;
      progress = charge.progress;
      glowHex = PULSE_GLOW_HEX;
    }
    if (active && glowHex) {
      vibrationPhaseRef.current += delta * VIBRATION_HZ * Math.PI * 2;
      glowColorRef.current.set(glowHex);
    }
    // Apply glow + jitter (restore base when idle — one lerp, cheap).
    const group = groupRef.current;
    if (group) {
      if (active) {
        const jitter = VIBRATION_AMPLITUDE_M * (0.5 + 0.5 * progress);
        group.position.x = Math.sin(vibrationPhaseRef.current) * jitter;
        group.position.z = Math.cos(vibrationPhaseRef.current * 1.7) * jitter * 0.6;
      } else {
        vibrationPhaseRef.current = 0;
        group.position.x = 0;
        group.position.z = 0;
      }
    }
    for (const entry of materialsRef.current) {
      if (active) {
        entry.material.emissive.copy(glowColorRef.current);
        entry.material.emissiveIntensity = GLOW_INTENSITY * (0.4 + 0.6 * progress);
      } else {
        entry.material.emissive.copy(entry.baseColor);
        entry.material.emissiveIntensity = entry.baseIntensity;
      }
    }
  });

  return (
    <group ref={groupRef}>
      <BlenderAsset
        asset="tool.diapason"
        // Perf (#46): the tool is a wrist-mounted prop — its shadow is invisible
        // noise, so it skips the shadow pass entirely (11 merged meshes stay
        // out of the key light's shadow map).
        castShadow={false}
        receiveShadow={false}
        onNodesReady={(nodes) => {
          nodesRef.current = nodes;
          captureMaterials(nodes);
        }}
        {...props}
      />
    </group>
  );
}
