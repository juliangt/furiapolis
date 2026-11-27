import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MathUtils, type Object3D } from 'three';
import type { ThreeElements } from '@react-three/fiber';
import { BlenderAsset, type NamedNodeMap } from '@/assets-pipeline';
import { useToolStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import {
  ACTIVE_FLAG_ROTATION_Z,
  INDICATOR_DAMP_LAMBDA,
  indicatorTargetRotations,
} from './diapasonIndicatorMath';

/** Nodes this component animates, resolved from the .glb named nodes. */
const INDICATOR_NODES = ['IndicatorSlot0', 'IndicatorSlot1', 'IndicatorSlot2'] as const;

/**
 * Mounting helper for Kael's tool (asset `tool.diapason`, CHR-02).
 *
 * Renders the .glb via `BlenderAsset` and rotates the `IndicatorSlot0..2`
 * windows toward the active slot from `toolStore` — everything in `useFrame`
 * mutating three.js objects directly (AGENTS.md rule 1: no React state per
 * frame; the store read is a subscription, not a render driver).
 *
 * Placement: the asset is authored to mount on Kael's `ForkMount` anchor
 * (+Y toward the hand, origin at bracelet center) — the parent positions
 * this component there (player integration lands in E07d part 4).
 */
export function DiapasonTool(props: ThreeElements['group']) {
  const activeSlotIndex = useToolStore((s) => s.activeSlotIndex);
  const nodesRef = useRef<NamedNodeMap>({});
  // Targets live in a ref (mutated per slot change, applied per frame).
  const targetsRef = useRef<number[]>(indicatorTargetRotations(activeSlotIndex));

  useEffect(() => {
    targetsRef.current = indicatorTargetRotations(activeSlotIndex);
  }, [activeSlotIndex]);

  useFrame(() => {
    // Issue #187: indicator damping runs on the SIMULATION clock — frozen
    // (0) while paused, clamped to 0.1 s on tab refocus.
    const delta = getGameDelta();
    if (delta === 0) return;
    const nodes = nodesRef.current;
    if (!nodes || Object.keys(nodes).length === 0) return;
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
  });

  return (
    <BlenderAsset
      asset="tool.diapason"
      // Perf (#46): the tool is a wrist-mounted prop — its shadow is invisible
      // noise, so it skips the shadow pass entirely (11 merged meshes stay
      // out of the key light's shadow map).
      castShadow={false}
      receiveShadow={false}
      onNodesReady={(nodes) => {
        nodesRef.current = nodes;
      }}
      {...props}
    />
  );
}
