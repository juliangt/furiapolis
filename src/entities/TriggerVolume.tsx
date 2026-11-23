import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Vec3 } from '@/core/config';
import { gameEvents } from '@/core/events';
import { InteractiveNode } from './InteractiveNode';
import { playerRuntime } from './playerRuntime';
import { volumeContains, type VolumeShapeProps } from './volumeShape';

/**
 * Generic zone trigger (E07c, issue #38 part 4): an invisible region that
 * emits `trigger:entered` / `trigger:exited` on the event bus when the
 * player's capsule center crosses its boundary (edge-triggered, RF-132 —
 * once per entry, re-armed on exit, never per frame while inside).
 *
 * Same cheap containment model as `DamageVolume`/`KillVolume`: a per-frame
 * O(1) test against `playerRuntime.position` (the player is a kinematic
 * character controller, so Rapier sensors add cost without reliability).
 * Shapes come from the shared `volumeShape` plumbing (oriented box, sphere,
 * beam) so level data uses one vocabulary for zones and hazards.
 *
 * Consumers subscribe on the bus (`gameEvents.on('trigger:entered', ...)`)
 * — the volume itself has no gameplay semantics, which keeps it generic
 * (puzzle doors, checkpoint zones, music stingers, tutorial prompts).
 *
 * Built on `InteractiveNode` (store registration + lifecycle events); its
 * placeholder float/spin animation is skipped because a volume must not move.
 */
export interface TriggerVolumeProps extends VolumeShapeProps {
  id: string;
  /** Region center in world space. BEAM: segment base. */
  position?: Vec3;
}

const VOLUME_COLOR = '#3fa34d';

export function TriggerVolume({ id, position = [0, 0, 0], ...shape }: TriggerVolumeProps) {
  const wasInsideRef = useRef(false);
  // Stable props snapshot (frame code never allocates per frame).
  const shapeRef = useRef(shape);

  useFrame(() => {
    const inside = volumeContains(shapeRef.current, position, playerRuntime.position);
    // Edge-trigger: emit only on the inside↔outside transitions.
    if (inside !== wasInsideRef.current) {
      gameEvents.emit(inside ? 'trigger:entered' : 'trigger:exited', { id });
      wasInsideRef.current = inside;
    }
  });

  return (
    <InteractiveNode id={id} position={position}>
      {/* Faintly debug-visible trigger region (no physics body needed). */}
      <mesh visible={false}>
        <boxGeometry args={[0.5, 0.5, 0.5]} />
        <meshBasicMaterial color={VOLUME_COLOR} transparent opacity={0.15} />
      </mesh>
    </InteractiveNode>
  );
}
