import { useEffect } from 'react';
import type { Vec3 } from '@/core/config';
import { gameEvents } from '@/core/events';
import { isInsideOrientedBox } from '@/core/systems/volumeShapes';
import {
  registerGravityZone,
  setGravityZoneEnabled,
  type GravityZoneDef,
} from '@/core/systems/gravityZones';
import { InteractiveNode } from '@/entities/InteractiveNode';

export interface GravityZoneProps {
  id: string;
  /** Box center in world space. */
  position?: Vec3;
  /** Full box extents in m. */
  size?: Vec3;
  /** Box orientation about +Y, in rad (level boxes are yaw-oriented). */
  yaw?: number;
  /** Requested gravity multiplier (clamped 0.3×–2× on resolution). */
  scale?: number;
  /** Higher priority wins when zones overlap. */
  priority?: number;
  /**
   * Inverted (ceiling) stretch. Currently maps to the plan-approved
   * "strong low gravity" fallback via GRAVITY_ZONE_CONFIG (issue #16
   * Risks); Part 2 can flip to true inversion by config alone.
   */
  inverted?: boolean;
  /**
   * Coil-emitter wiring (issue #16 part 1): id of a high-frequency emitter
   * whose `frequency:emitter-changed` events enable/disable this zone.
   * Omitted → the zone is always active.
   */
  enabledBy?: string;
  /** Start disabled until the emitter activates (only with `enabledBy`). */
  startDisabled?: boolean;
}

/**
 * GravityZone volume (E15 N7, issue #16 part 1 — SPEC 06 §1.1 "gravedad
 * alterada", SPEC 02 §2 system family): a yaw-oriented box that scales the
 * player's gravity (0.3×–2×) while occupied.
 *
 * Resolution/transition math lives in `core/systems/gravityZones.ts` (pure,
 * unit-tested); this component is composition only: it registers the
 * volume + containment test in the zone registry on mount (the Player
 * controller probes the registry per frame — same pattern as the wade
 * registry / KillVolume containment, no Rapier sensor needed since the
 * player is kinematic), and optionally binds the zone to a coil emitter
 * through the `frequency:emitter-changed` bus event.
 *
 * No per-frame React state anywhere (AGENTS.md rule 1).
 */
export function GravityZone({
  id,
  position = [0, 0, 0],
  size = [6, 6, 6],
  yaw = 0,
  scale = 0.3,
  priority = 0,
  inverted = false,
  enabledBy,
  startDisabled = false,
}: GravityZoneProps) {
  const center = { x: position[0], y: position[1], z: position[2] };
  const half = { hx: size[0] / 2, hy: size[1] / 2, hz: size[2] / 2 };

  // Registry lifetime follows the component (levels mount/unmount zones).
  useEffect(() => {
    const def: GravityZoneDef = {
      id,
      scale,
      priority,
      inverted,
      enabled: enabledBy ? !startDisabled : true,
    };
    const unregister = registerGravityZone({
      def,
      contains: (point) => isInsideOrientedBox(point, center, half, yaw),
    });
    return unregister;
    // Level data is static per mount: re-register only if the id changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Coil-as-emitter hook: a high-frequency coil (FrequencyNode family)
  // flips the zone through the same bus event every puzzle emitter uses.
  useEffect(() => {
    if (!enabledBy) return;
    return gameEvents.on('frequency:emitter-changed', ({ id: emitterId, active }) => {
      if (emitterId === enabledBy) setGravityZoneEnabled(id, active);
    });
  }, [enabledBy, id]);

  return (
    <InteractiveNode id={id} position={position}>
      {/* Invisible volume marker (debug aid, no physics body — detection is
          the O(1) containment probe in the Player tick). */}
      <mesh visible={false}>
        <boxGeometry args={[size[0], size[1], size[2]]} />
        <meshBasicMaterial color="#3fb8af" transparent opacity={0.12} />
      </mesh>
    </InteractiveNode>
  );
}
