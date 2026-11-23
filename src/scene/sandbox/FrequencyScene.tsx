import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { SPAWN_CONFIG, WORLD_PALETTE, type Vec3 } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useSettingsStore, useToolStore, type ToolMode } from '@/core/store';
import { classifyBand, type ReceptorEffect } from '@/core/systems/frequency';
import { targetingRuntime } from '@/core/systems/targeting';
import { TargetingSystem } from '@/scene/TargetingSystem';
import { AbsorbSystem } from '@/scene/AbsorbSystem';
import { InjectSystem } from '@/scene/InjectSystem';
import { InvertSystem } from '@/scene/InvertSystem';
import { PulseSystem } from '@/scene/PulseSystem';
import {
  FrequencyNode,
  Player,
  getFrequencyNode,
  setEmitterActive,
  setReceiverBusy,
  setReceiverCurrentEffect,
  type FrequencyNodeProps,
} from '@/entities';

/**
 * Dev-only frequency sandbox (E03 parts 3–4 / issue #4).
 *
 * Entered via `?scene=frequency` (see Experience.tsx), dev-gated like the
 * E02 game-feel sandbox. Instantiates emitters and receivers PURELY from the
 * declarative data array below — no per-node JSX. Validates the
 * FrequencyNode entity contract (registry, runtime, placeholder visuals,
 * named anchors) and Part 4 targeting/reticle states (RF-101).
 *
 * The two `em.overlap.*` emitters sit angularly overlapped from the typical
 * aim position to demo SPEC 03 §7 case 3 (smallest angular distance wins).
 *
 * Dev console bridges (all mount-scoped):
 * - `__toggleEmitter(id, active)` — emitter inactive → reticle rejects; also
 *   cancels an in-flight absorb channel (§7 case 1).
 * - `__fillSlot(hz)` — fake-capture a sample into the active slot.
 * - `__setMode(mode)` — switch the tool mode ('absorb' | 'inject' | 'invert' | 'pulse'; parts 6–7).
 * - `__setReceiverBusy(id, busy)` — §7 case 2 busy rejection.
 * - `__lockTool()` / `__startCapture(id)` / `__stopCapture()` — Diapasón
 *   lock and channeling states (`locked-in-range`, `locked-diapason`).
 * - `__fall()` — death mid-channel → absorb cancels, slots keep checkpoint
 *   content on respawn (§7 case 5).
 * - `__toolState()` — prints slots + capture state (absorb observability).
 *
 * Part 6 (inject mode): `InjectSystem` runs the 0.3 s cast / 0.5 s cooldown
 * pipeline; each receiver has a placeholder mechanism (coil / platform /
 * gate) animated in `useFrame` from the runtime's `currentEffect` — spin
 * (`direction`/`speedScale`) or slide/rise (`targetState`), then it clears
 * `busy` after the placeholder duration so the next injection can proceed.
 */

const SPAWN: Vec3 = [SPAWN_CONFIG.position[0], SPAWN_CONFIG.capsuleHeight / 2 + 0.1, 4];

const COLOR_GROUND = '#1c2135';
const COLOR_PEDESTAL = '#3d4a70';

/**
 * Declarative node layout (single source of truth for this test scene).
 * The multi-band receiver `rx.multi.1` exercises the per-band effect table;
 * its effects are placeholders so Part 6 has data to consume.
 */
const TEST_NODES: FrequencyNodeProps[] = [
  { id: 'em.baja.1', kind: 'emitter', bands: ['baja'], hz: 18.5, position: [-4, 1.2, -3] },
  { id: 'em.media.1', kind: 'emitter', bands: ['media'], hz: 45, position: [0, 1.2, -5] },
  { id: 'em.alta.1', kind: 'emitter', bands: ['alta'], hz: 92, position: [4, 1.2, -3] },
  {
    id: 'rx.baja.1',
    kind: 'receiver',
    bands: ['baja'],
    effects: { baja: { speedScale: 0.5 } satisfies ReceptorEffect },
    position: [-4, 1.2, 3],
  },
  { id: 'rx.media.1', kind: 'receiver', bands: ['media'], position: [0, 1.2, 5] },
  {
    id: 'rx.multi.1',
    kind: 'receiver',
    bands: ['baja', 'media', 'alta'],
    effects: { baja: { direction: -1 }, alta: { targetState: 'gate.open' } },
    position: [4, 1.2, 3],
  },
  // SPEC 03 §7 case 3: two angularly overlapped emitters — from the spawn
  // view both fall inside the 6° aim cone; the more centered one wins.
  { id: 'em.overlap.a', kind: 'emitter', bands: ['media'], hz: 50, position: [-8, 1.2, -3] },
  { id: 'em.overlap.b', kind: 'emitter', bands: ['alta'], hz: 90, position: [-9, 1.2, -3] },
];

/** Pedestal so nodes read as physical objects (visual only, no gameplay). */
function Pedestal({ position }: { position: Vec3 }) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <cylinderGeometry args={[0.6, 0.7, 1, 12]} />
      <meshStandardMaterial color={COLOR_PEDESTAL} roughness={0.6} metalness={0.15} />
    </mesh>
  );
}

// ---------------------------------------------------------------------------
// Placeholder receiver mechanisms (part 6) — simple reactions hooked to the
// runtime's `currentEffect`. R3F refs animated in useFrame: no per-frame
// React state. The scene clears `busy` + `currentEffect` after the
// placeholder duration so §7 case 2's busy window is observable and the
// next injection can proceed.
// ---------------------------------------------------------------------------

/** Placeholder effect duration in s (sandbox-only; real effects live in puzzle data). */
const PLACEHOLDER_EFFECT_DURATION = 2;
const MECHANISM_Y = 0.5;

type MechanismKind = 'coil' | 'platform' | 'gate';

/** Which placeholder mechanism each test receiver drives. */
const RECEIVER_MECHANISMS: Record<string, MechanismKind> = {
  'rx.baja.1': 'platform',
  'rx.media.1': 'coil',
  'rx.multi.1': 'gate',
};

/**
 * Placeholder mechanism actor: reads the receiver runtime's `currentEffect`
 * each frame and animates accordingly. `targetState` → rises (gate opens);
 * otherwise spins with `speedScale` × `direction` (§7 case 6: per-band
 * effect from the table). Idles back to its base transform when cleared.
 */
function ReceiverMechanism({ id, kind }: { id: string; kind: MechanismKind }) {
  const groupRef = useRef<Group>(null);
  const elapsedRef = useRef(0);

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;
    const effect = getFrequencyNode(id)?.currentEffect ?? null;

    if (!effect) {
      // Ease back to the base pose (cheap lerp; no React state).
      group.position.y += (MECHANISM_Y - group.position.y) * Math.min(1, delta * 4);
      group.position.x += (0 - group.position.x) * Math.min(1, delta * 4);
      return;
    }

    elapsedRef.current += delta;
    const speed = effect.speedScale ?? 1;
    const direction = effect.direction ?? 1;
    if (effect.targetState) {
      // Gate opens: rise up to +1.2 m from the base pose.
      group.position.y = Math.min(MECHANISM_Y + 1.2, group.position.y + delta * 2 * speed);
    } else {
      // Spin / slide with the effect's speed and direction.
      group.rotation.y += delta * 3 * speed * direction;
      group.position.x = Math.max(-1, Math.min(1, group.position.x + delta * direction * speed));
    }

    if (elapsedRef.current >= PLACEHOLDER_EFFECT_DURATION) {
      elapsedRef.current = 0;
      setReceiverCurrentEffect(id, null);
      setReceiverBusy(id, false);
    }
  });

  return (
    <group ref={groupRef} position={[0, MECHANISM_Y, 0]}>
      {kind === 'coil' && (
        <mesh castShadow>
          <torusKnotGeometry args={[0.18, 0.06, 48, 8]} />
          <meshStandardMaterial color="#8fd3ff" emissive="#45C8D8" emissiveIntensity={0.8} />
        </mesh>
      )}
      {kind === 'platform' && (
        <mesh castShadow>
          <boxGeometry args={[0.7, 0.12, 0.7]} />
          <meshStandardMaterial color="#e8b45a" emissive="#E8A33D" emissiveIntensity={0.5} />
        </mesh>
      )}
      {kind === 'gate' && (
        <mesh castShadow>
          <boxGeometry args={[0.9, 0.9, 0.12]} />
          <meshStandardMaterial color="#c86adf" emissive="#8A4BC8" emissiveIntensity={0.5} />
        </mesh>
      )}
    </group>
  );
}

/**
 * Dev console bridges standing in for the future inject/puzzle system and
 * Part 5 mode inputs, so every RF-101 reticle state is observable now.
 * Mount-scoped, never touched per frame.
 */
function useSandboxDevBridges(nodes: readonly FrequencyNodeProps[]) {
  useEffect(() => {
    const bridge = window as unknown as Record<string, unknown>;
    const tool = useToolStore.getState;
    bridge.__toggleEmitter = (id: string, active: boolean) => {
      console.info(`[frequency-sandbox] emitter ${id} → ${active ? 'active' : 'inactive'}`);
      setEmitterActive(id, active);
    };
    bridge.__fillSlot = (hz: number) => {
      const band = classifyBand(hz);
      if (!band) {
        console.info(`[frequency-sandbox] ${hz} Hz is out of band; slot untouched`);
        return;
      }
      tool().commitCaptureToActiveSlot({
        emitterId: 'dev',
        sample: { hz, phase: 1, band, sourceId: 'dev' },
      });
      console.info(`[frequency-sandbox] active slot filled with ${hz} Hz (${band})`);
    };
    bridge.__setMode = (mode: ToolMode) => {
      tool().setMode(mode);
      console.info(`[frequency-sandbox] tool mode → ${mode}`);
    };
    bridge.__setReceiverBusy = (id: string, busy: boolean) => {
      console.info(`[frequency-sandbox] receiver ${id} busy=${busy}`);
      setReceiverBusy(id, busy);
    };
    bridge.__lockTool = () => {
      tool().lockTool(performance.now());
      console.info('[frequency-sandbox] Diapasón locked (chillido)');
    };
    bridge.__startCapture = (id: string) => {
      tool().startCapture(id);
      console.info(`[frequency-sandbox] channeling ${id} (reticle → locked-in-range)`);
    };
    bridge.__stopCapture = () => {
      tool().cancelCapture();
      console.info('[frequency-sandbox] channeling cancelled');
    };
    bridge.__fall = () => {
      console.info('[frequency-sandbox] player fell (death path, §7 case 5)');
      gameEvents.emit('player:fell', { sourceId: 'dev' });
    };
    bridge.__toolState = () => {
      const { slots, activeSlotIndex, capture } = tool();
      console.info(
        '[frequency-sandbox] slots:',
        slots.map((s, i) => {
          const mark = i === activeSlotIndex ? '*' : '';
          return s.kind === 'filled' ? `${mark}${s.sample.hz}Hz(${s.sample.band})` : `${mark}${s.kind}`;
        }).join(' | '),
        '— capture:',
        capture.active ? `${capture.sourceId} @ ${(capture.progress * 100).toFixed(0)}%` : 'idle',
        '— target:',
        targetingRuntime.targetId ?? 'none',
        targetingRuntime.state,
      );
    };
    console.info(
      '[frequency-sandbox] emitters:',
      nodes.filter((n) => n.kind === 'emitter').map((n) => n.id).join(', '),
      '— bridges: __toggleEmitter, __fillSlot(hz), __setMode(mode), __setReceiverBusy, __lockTool, __startCapture(id), __stopCapture(), __fall(), __toolState()',
    );
    return () => {
      delete bridge.__toggleEmitter;
      delete bridge.__fillSlot;
      delete bridge.__setMode;
      delete bridge.__setReceiverBusy;
      delete bridge.__lockTool;
      delete bridge.__startCapture;
      delete bridge.__stopCapture;
      delete bridge.__fall;
      delete bridge.__toolState;
    };
  }, [nodes]);
}

export function FrequencyScene() {
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);

  // The frequency sandbox is a gameplay scene: third-person player camera.
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  // SPEC 03 §7 case 5: save the initial checkpoint at spawn so a death
  // mid-channel restores the slots as they were at spawn time.
  useEffect(() => {
    useToolStore.getState().saveCheckpoint();
  }, []);

  useSandboxDevBridges(TEST_NODES);

  return (
    <>
      {/* --- Targeting frame system (RF-101): writes the targeting snapshot. */}
      <TargetingSystem />
      {/* --- Absorb mode (part 5): runs after targeting in the frame order. */}
      <AbsorbSystem />
      {/* --- Inject mode (part 6): cast + cooldown + informative rejection. */}
      <InjectSystem />
      {/* --- Invert mode (part 7): pressed-edge phase toggle on the slot. --- */}
      <InvertSystem />
      {/* --- Pulse mode (part 7): 0.6 s hold -> area event + Stability cost. */}
      <PulseSystem />

      {/* --- Floor + perimeter (self-contained like the E02 sandbox). ------ */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[16, 0.25, 12]} position={[0, -0.25, 0]} friction={0.9} />
        <CuboidCollider args={[16, 7, 0.5]} position={[0, 7, -12.5]} />
        <CuboidCollider args={[16, 7, 0.5]} position={[0, 7, 12.5]} />
        <CuboidCollider args={[0.5, 7, 12]} position={[-16.5, 7, 0]} />
        <CuboidCollider args={[0.5, 7, 12]} position={[16.5, 7, 0]} />
      </RigidBody>
      <mesh position={[0, -0.5, 0]} receiveShadow rotation-x={-Math.PI / 2}>
        <planeGeometry args={[32, 24]} />
        <meshStandardMaterial color={COLOR_GROUND} roughness={0.7} metalness={0.1} />
      </mesh>

      {/* --- Nodes purely from data: pedestal + FrequencyNode per entry. --- */}
      {TEST_NODES.map((node) => {
        const mechanism = node.kind === 'receiver' ? RECEIVER_MECHANISMS[node.id] : undefined;
        return (
          <group key={node.id}>
            <Pedestal position={[node.position?.[0] ?? 0, 0.5, node.position?.[2] ?? 0]} />
            <FrequencyNode {...node} />
            {/* Placeholder mechanism driven by the runtime's currentEffect. */}
            {mechanism && <ReceiverMechanism id={node.id} kind={mechanism} />}
            {/* Gold marker tile so receiver vs emitter rows read at a glance. */}
            <mesh
              position={[node.position?.[0] ?? 0, 0.01, (node.position?.[2] ?? 0) + 1.2]}
              rotation-x={-Math.PI / 2}
            >
              <planeGeometry args={[0.5, 0.5]} />
              <meshBasicMaterial color={WORLD_PALETTE.accentGold} />
            </mesh>
          </group>
        );
      })}

      {/* --- Player ---------------------------------------------------------- */}
      <Player position={SPAWN} />
    </>
  );
}
