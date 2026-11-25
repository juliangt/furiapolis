import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AnimationMixer, LoopOnce, LoopRepeat, type AnimationAction, type AnimationClip } from 'three';
import { BlenderAsset, useBlenderModel, type NamedNodeMap } from '@/assets-pipeline';
import { WORLD_PALETTE, type Vec3 } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useGameStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import { BaseActor } from './BaseActor';
import {
  getVarga,
  registerVarga,
  setVargaClip,
  unregisterVarga,
  type VargaClipName,
} from './vargaRuntime';

/** Root node of the char.varga clone (mixer binding anchor). */
const VARGA_ROOT_NODE = 'FUR_CHR_03_Varga';

const DEFAULT_CROSSFADE_S = 0.25;

export interface VargaProps {
  id: string;
  position?: Vec3;
  rotationY?: number;
  clip?: VargaClipName;
}

/**
 * Dr. Varga (CHR-03) — non-combat NPC (SPEC 09 §N7, issue #16 part 4).
 *
 * Present but never fought: NO damage volume, NO detection participation.
 * The entity mounts the `char.varga` clone as children of a FIXED
 * `BaseActor` body with no colliders (children own collision — the NPC is
 * stationary scenery and must never push Kael). Animation: the prompt's 5
 * clips (idle / talk / gesture_reveal / work / collapse) driven through
 * `vargaRuntime` — refs only inside the frame (AGENTS rule 1).
 *
 * Scripted beats: the scene's narrative conductor calls `setVargaClip` —
 * `talk` while a Varga beat plays, `gesture_reveal` on each disconnection
 * step, `collapse` on the finale — so the confrontation reads as SCRIPTED,
 * not combat (issue #16 part 4; production text lands with SPEC 10).
 */
export function Varga({ id, position = [0, 0, 0], rotationY = 0, clip = 'idle' }: VargaProps) {
  const registerEntity = useGameStore((state) => state.registerEntity);
  const unregisterEntity = useGameStore((state) => state.unregisterEntity);
  const model = useBlenderModel('char.varga');

  // --- Frame-loop state (refs only — AGENTS.md rule 1) --------------------
  const nodesRef = useRef<NamedNodeMap | null>(null);
  const mixerRef = useRef<AnimationMixer | null>(null);
  const actionsRef = useRef<Partial<Record<VargaClipName, AnimationAction>>>({});
  const currentClipRef = useRef<VargaClipName | null>(null);
  /** Remaining one-shot time (s); > 0 = hold, then return to idle. */
  const onceRemainingSRef = useRef(0);

  // Asset binding (same route as KaelModel / WatcherAutomaton).
  const handleNodes = (nodes: NamedNodeMap) => {
    nodesRef.current = nodes;
    if (mixerRef.current || !nodes[VARGA_ROOT_NODE]) return;
    mixerRef.current = new AnimationMixer(nodes[VARGA_ROOT_NODE]);
  };

  useEffect(
    () => () => {
      mixerRef.current?.stopAllAction();
      mixerRef.current = null;
      actionsRef.current = {};
      currentClipRef.current = null;
      nodesRef.current = null;
    },
    [],
  );

  useEffect(() => {
    registerEntity(id, 'scenery');
    gameEvents.emit('entity:spawned', { id, kind: 'scenery' });
    registerVarga(id);
    if (clip !== 'idle') setVargaClip(id, clip, { once: false });
    return () => {
      unregisterVarga(id);
      unregisterEntity(id);
      gameEvents.emit('entity:removed', { id });
    };
  }, [id, registerEntity, unregisterEntity, clip]);

  // Frame side: resolve the requested clip, cross-fade, tick the mixer.
  useFrame(() => {
    const mixer = mixerRef.current;
    if (!mixer) return;

    const entry = getVarga(id);
    if (!entry) return;

    // One-shot bookkeeping: after the clip ends, fall back to idle.
    if (onceRemainingSRef.current > 0) {
      onceRemainingSRef.current -= getGameDelta();
      if (onceRemainingSRef.current <= 0 && entry.once) {
        entry.clip = entry.returnClip;
        entry.once = false;
      }
    }

    applyVargaClip(
      mixer,
      actionsRef.current,
      currentClipRef,
      entry.clip,
      entry.once,
      onceRemainingSRef,
      model.animations,
      getGameDelta(),
    );
  });

  return (
    <BaseActor
      id={id}
      kind="scenery"
      dynamic={false}
      position={position}
      rotation={[0, rotationY, 0]}
      color={WORLD_PALETTE.accentGold}
    >
      <BlenderAsset asset="char.varga" onNodesReady={handleNodes} />
    </BaseActor>
  );
}

// ---------------------------------------------------------------------------
// Animation application (module-level, refs passed as plain args — same
// pattern as WatcherAutomaton.applyClip; keeps per-frame mutation out of the
// component so the react-hooks ref-immutability rule holds).
// ---------------------------------------------------------------------------

type VargaActionMap = Partial<Record<VargaClipName, AnimationAction>>;

/** Cross-fades to `requested`; measures the one-shot hold from clip length. */
function applyVargaClip(
  mixer: AnimationMixer,
  actions: VargaActionMap,
  currentClipRef: { current: VargaClipName | null },
  requested: VargaClipName,
  isOnce: boolean,
  onceRemainingSRef: { current: number },
  animations: AnimationClip[],
  deltaS: number,
): void {
  mixer.update(deltaS);
  if (requested === currentClipRef.current) return;
  const clipData = animations.find((a) => a.name === requested);
  if (!clipData) return; // asset not bound yet — retry next frame
  let action = actions[requested];
  if (!action) {
    action = mixer.clipAction(clipData);
    actions[requested] = action;
  }
  const prev = currentClipRef.current ? actions[currentClipRef.current] : null;
  action.reset();
  action.setLoop(isOnce ? LoopOnce : LoopRepeat, Infinity);
  if (isOnce) {
    action.clampWhenFinished = true;
    onceRemainingSRef.current = clipData.duration;
  }
  action.fadeIn(DEFAULT_CROSSFADE_S).play();
  prev?.fadeOut(DEFAULT_CROSSFADE_S);
  currentClipRef.current = requested;
}
