import { useEffect } from 'react';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { SPAWN_CONFIG, WORLD_PALETTE, type Vec3 } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useSettingsStore, useToolStore } from '@/core/store';
import { classifyBand, type ReceptorEffect } from '@/core/systems/frequency';
import { targetingRuntime } from '@/core/systems/targeting';
import { TargetingSystem } from '@/scene/TargetingSystem';
import { AbsorbSystem } from '@/scene/AbsorbSystem';
import {
  FrequencyNode,
  Player,
  setEmitterActive,
  setReceiverBusy,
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
 * - `__setReceiverBusy(id, busy)` — §7 case 2 busy rejection.
 * - `__lockTool()` / `__startCapture(id)` / `__stopCapture()` — Diapasón
 *   lock and channeling states (`locked-in-range`, `locked-diapason`).
 * - `__fall()` — death mid-channel → absorb cancels, slots keep checkpoint
 *   content on respawn (§7 case 5).
 * - `__toolState()` — prints slots + capture state (absorb observability).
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
      '— bridges: __toggleEmitter, __fillSlot(hz), __setReceiverBusy, __lockTool, __startCapture(id), __stopCapture(), __fall(), __toolState()',
    );
    return () => {
      delete bridge.__toggleEmitter;
      delete bridge.__fillSlot;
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
      {TEST_NODES.map((node) => (
        <group key={node.id}>
          <Pedestal position={[node.position?.[0] ?? 0, 0.5, node.position?.[2] ?? 0]} />
          <FrequencyNode {...node} />
          {/* Gold marker tile so receiver vs emitter rows read at a glance. */}
          <mesh
            position={[node.position?.[0] ?? 0, 0.01, (node.position?.[2] ?? 0) + 1.2]}
            rotation-x={-Math.PI / 2}
          >
            <planeGeometry args={[0.5, 0.5]} />
            <meshBasicMaterial color={WORLD_PALETTE.accentGold} />
          </mesh>
        </group>
      ))}

      {/* --- Player ---------------------------------------------------------- */}
      <Player position={SPAWN} />
    </>
  );
}
