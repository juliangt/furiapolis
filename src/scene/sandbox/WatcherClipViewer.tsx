import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AnimationMixer,
  LoopOnce,
  LoopRepeat,
  Vector3,
  type AnimationAction,
  type Object3D,
} from 'three';
import { BlenderAsset, getModelAsset, useBlenderModel, type NamedNodeMap } from '@/assets-pipeline';
import { getGameDelta } from '@/core/time';

/**
 * Dev-only ENM-01 clip viewer (E09 part 1, issue #10): plays the six
 * `enemy.watcher` FSM clips in the `?scene=stealth` prototype room so they
 * can be inspected without an FSM (Part 3 wires them for real, on the same
 * mixer route as `KaelModel`).
 *
 * Selection: `__watcherClip()` in the console lists the clips;
 * `__watcherClip('shriek')` plays one. Loop clips repeat; one-shots
 * (`alert`, `shriek`, `recover`) play once and freeze on the last frame.
 *
 * NO React state in the frame loop (AGENTS.md rule 1): mixer + actions live
 * in refs; only the clip *selection* is state (event-driven, dev console).
 */

/** Root node of the enemy.watcher clone (mixer binding anchor). */
const WATCHER_ROOT_NODE = 'FUR_ENM_01_Watcher';
/** Display spot in the stealth room's north-west corner. */
const VIEWER_POS: [number, number, number] = [-12, 0, -8];

/** Scratch vector for the debug bridge (never per-frame state). */
const _v = new Vector3();

/** Clips declared in the registry entry (contract verified by assets:verify). */
const DECLARED_CLIPS = getModelAsset('enemy.watcher').animations ?? [];
/** One-shot clips: play once and hold the final pose. */
const ONE_SHOTS = new Set(['alert', 'shriek', 'recover']);

export function WatcherClipViewer() {
  // Shared cached GLTF (registry route) — provides the clip list.
  const model = useBlenderModel('enemy.watcher');
  const [clipName, setClipName] = useState<string>(DECLARED_CLIPS[0] ?? 'idle');
  // Mixer readiness flag (event-driven from onNodesReady; NOT per-frame state).
  const [mixerReady, setMixerReady] = useState(false);
  const mixerRef = useRef<AnimationMixer | null>(null);
  const actionsRef = useRef<Map<string, AnimationAction>>(new Map());

  const handleNodes = (nodes: NamedNodeMap) => {
    if (mixerRef.current || !nodes[WATCHER_ROOT_NODE]) return;
    mixerRef.current = new AnimationMixer(nodes[WATCHER_ROOT_NODE]);
    headNodeRef.current = nodes['Head'] ?? null;
    setMixerReady(true);
  };

  // Build/cache the actions once the mixer exists.
  useEffect(() => {
    const mixer = mixerRef.current;
    if (!mixer) return;
    const byName = new Map(model.animations.map((clip) => [clip.name, clip]));
    for (const name of DECLARED_CLIPS) {
      const clip = byName.get(name);
      if (!clip) continue;
      const action = mixer.clipAction(clip);
      action.loop = ONE_SHOTS.has(name) ? LoopOnce : LoopRepeat;
      action.clampWhenFinished = ONE_SHOTS.has(name);
      actionsRef.current.set(name, action);
    }
  }, [model, mixerReady]);

  // Clip switching (event-driven — dev bridge, never per-frame).
  useEffect(() => {
    const mixer = mixerRef.current;
    if (!mixer) return;
    mixer.stopAllAction();
    const action = actionsRef.current.get(clipName);
    action?.reset().fadeIn(0.15).play();
  }, [clipName, mixerReady]);

  useEffect(
    () => () => {
      mixerRef.current?.stopAllAction();
      mixerRef.current = null;
      actionsRef.current.clear();
    },
    [],
  );

  // Dev bridge: list/play clips from the console.
  const headNodeRef = useRef<Object3D | null>(null);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    bridge.__watcherClip = (name?: string) => {
      if (!name) return [...DECLARED_CLIPS];
      if (!DECLARED_CLIPS.includes(name)) return `unknown clip: ${name}`;
      setClipName(name);
      return `playing: ${name}`;
    };
    bridge.__watcherDebug = () => ({
      mixer: mixerRef.current !== null,
      mixerTime: mixerRef.current?.time ?? 0,
      actions: [...actionsRef.current.entries()].map(
        ([name, a]) => `${name}: w=${a.getEffectiveWeight().toFixed(2)} t=${a.time.toFixed(2)}`,
      ),
      current: clipName,
      headY: headNodeRef.current ? headNodeRef.current.getWorldPosition(_v).y : null,
    });
    return () => {
      delete bridge.__watcherClip;
      delete bridge.__watcherDebug;
    };
  }, [clipName]);

  useFrame(() => {
    // Simulation delta (RF-137): animations freeze while paused/hidden.
    const delta = getGameDelta();
    if (delta === 0) return;
    mixerRef.current?.update(delta);
  });

  return (
    <group position={VIEWER_POS}>
      {/* Display pedestal (viewer-only: no collision in the dev room). */}
      <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.1, 1.25, 0.1, 24]} />
        <meshStandardMaterial color="#2a324c" roughness={0.5} metalness={0.4} />
      </mesh>
      <BlenderAsset asset="enemy.watcher" onNodesReady={handleNodes} />
    </group>
  );
}
