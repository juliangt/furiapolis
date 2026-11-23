import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Vec3 } from '@/core/config';
import { gameEvents } from '@/core/events';
import { playerRuntime } from './playerRuntime';
import { fallTriggerShouldEmit, isInsideBox } from './killVolumeMath';
import { InteractiveNode } from './InteractiveNode';

export interface KillVolumeProps {
  id: string;
  /** Box center in world space. */
  position?: Vec3;
  /** Full box extents in m (defaults cover a wide, shallow floor below a level). */
  size?: Vec3;
}

const DEFAULT_SIZE: Vec3 = [40, 6, 40];
/** Faint debug tint so volumes are visible in dev builds. */
const VOLUME_COLOR = '#c0392b';

/**
 * Kill volume (SPEC 01 RF-004): a box region that respawns the player when
 * entered — falling is never damage. Detection is a cheap per-frame AABB
 * containment check against `playerRuntime.position` instead of a Rapier
 * sensor: the player is a kinematic character controller (moved via
 * `setNextKinematicTranslation`, not velocities) so contact events add
 * broadphase cost without being more reliable; the containment test is O(1),
 * allocation-free and unit-testable. Emission is edge-triggered via the bus
 * (`player:fell`) — once per entry, re-armed on exit.
 *
 * Built on `InteractiveNode` (store registration + lifecycle events); its
 * placeholder float/spin animation is skipped because a volume must not move.
 */
export function KillVolume({ id, position = [0, 0, 0], size = DEFAULT_SIZE }: KillVolumeProps) {
  const wasInsideRef = useRef(false);
  const center = { x: position[0], y: position[1], z: position[2] };
  const extents = { width: size[0], height: size[1], depth: size[2] };

  useFrame(() => {
    const inside = isInsideBox(playerRuntime.position, center, extents);
    if (fallTriggerShouldEmit(inside, wasInsideRef.current)) {
      gameEvents.emit('player:fell', { sourceId: id });
    }
    wasInsideRef.current = inside;
  });

  return (
    <InteractiveNode id={id} position={position}>
      {/* Invisible trigger box (debug-visible, no physics body needed). */}
      <mesh visible={false}>
        <boxGeometry args={[size[0], size[1], size[2]]} />
        <meshBasicMaterial color={VOLUME_COLOR} transparent opacity={0.15} />
      </mesh>
    </InteractiveNode>
  );
}
