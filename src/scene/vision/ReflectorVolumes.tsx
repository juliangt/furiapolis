import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import {
  BufferGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineLoop,
  MeshBasicMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { VISION_CONFIG } from '@/core/config';
import { useSettingsStore, useVisionStore } from '@/core/store';
import { revealLayerVisible } from '@/core/systems';
import {
  getReflectorFocusRegistrations,
  subscribeReflectorFoci,
  type ReflectorFocusRegistration,
} from '@/core/systems';
import { rimCirclePoints, sphericalCapParams } from './coneVolumeMath';

/**
 * Reflector lit-volume layer of Schematic Vision (SPEC 04 §4 — D-17 light-
 * volume reveal, E13 part 2, issue #14 — RF-065: the drawn volume IS the
 * computed one).
 *
 * Consumes the `core/systems/reflectorFocus` registry: each ShadowCaster
 * registers its live `LightFocusParams` (the SAME object the detection
 * condition 3 consumes) and mutates origin/direction per frame as the rotor
 * turns — this layer reads that object every frame, so the drawn volume
 * tracks the aim exactly, never an approximation.
 *
 * Rendering: spherical-cap lit volume centered on the origin, opening +Z
 * (identical construction to `WatcherCone`), oriented per frame with a
 * quaternion from +Z to the live
 * direction (reflectors pitch down, unlike the flat watcher cones). 30% fill
 * + solid rim; hidden entirely while the focus is inactive.
 *
 * Zero cost when Vision is off: the useFrame reads one boolean and skips
 * everything. React re-renders happen ONLY on registration changes
 * (reflector mount/unmount — never per frame, AGENTS.md rule 1).
 *
 * Scene-composition only: imports core, never entities/ or levels/. Meshes
 * are tagged `excludeVision` so the schematic swap never touches them.
 */

/** Scratch quaternion/vector (frame-side, mutated in place). */
const _quat = new Quaternion();
const _target = new Vector3();

export function ReflectorVolumes() {
  const registrations = useSyncExternalStore(
    subscribeReflectorFoci,
    getReflectorFocusRegistrations,
  );

  return (
    <>
      {registrations.map((registration) => (
        <ReflectorVolume key={registration.id} registration={registration} />
      ))}
    </>
  );
}

/** One drawn lit volume bound to one registration (frame-side mutation only). */
function ReflectorVolume({ registration }: { registration: ReflectorFocusRegistration }) {
  const groupRef = useRef<Group>(null);
  const { focus } = registration;

  // Same pure derivation as `WatcherCone` from the registered (detection)
  // params: spherical cap centered on the group origin (the focus), opening
  // +Z (issue #117 — the detection test is a spherical cap, so the drawn
  // surface is that cap, not a flat cone). angle/distance are mount-time
  // constants of the reflector.
  const { geometry, rim, rimLoop, fillMaterial } = useMemo(() => {
    const { radius, thetaLength } = sphericalCapParams(focus.distance, focus.angle);
    const geometry = new SphereGeometry(radius, 32, 8, 0, Math.PI * 2, 0, thetaLength);
    geometry.rotateX(Math.PI / 2); // cap pole +Y → +Z

    const rim = new BufferGeometry();
    const segments = 64;
    const points: number[] = [];
    for (const point of rimCirclePoints(focus.distance, focus.angle, segments)) {
      points.push(point.x, point.y, point.z);
    }
    rim.setAttribute('position', new Float32BufferAttribute(points, 3));

    const rimMaterial = new LineBasicMaterial({
      color: VISION_CONFIG.reflectorVolume.rimColor,
      transparent: true,
      opacity: VISION_CONFIG.reflectorVolume.rimOpacity,
      depthWrite: false,
    });
    const fillMaterial = new MeshBasicMaterial({
      color: VISION_CONFIG.reflectorVolume.fillColor,
      transparent: true,
      opacity: VISION_CONFIG.reveal.coneOpacity,
      side: 2 /* DoubleSide — readable from outside and inside the volume */,
      depthWrite: false,
    });
    return { geometry, rim, rimLoop: new LineLoop(rim, rimMaterial), fillMaterial };
  }, [focus.angle, focus.distance]);

  // Dispose GPU resources on unmount (scene switches recreate the layer).
  useEffect(() => {
    return () => {
      geometry.dispose();
      rim.dispose();
      rimLoop.material.dispose();
      fillMaterial.dispose();
    };
  }, [geometry, rim, rimLoop, fillMaterial]);

  useFrame(() => {
    // Zero cost while Vision is off: one boolean compare, everything stays
    // hidden and untouched.
    const { visionActive } = useVisionStore.getState();
    const group = groupRef.current;
    if (!group) return;
    // Light-volume reveal toggle (RF-022, issue #124): a disabled layer stays
    // hidden even while Vision is active (applied live, per frame compare).
    const layerEnabled = revealLayerVisible(
      visionActive,
      useSettingsStore.getState().revealLayers,
      'light-volume',
    );
    if (!layerEnabled || !focus.active) {
      if (group.visible) group.visible = false;
      return;
    }

    // Frame-side pose from the SAME live focus object the detection consumed
    // this frame (entity-mutated registry state — no React involvement).
    if (!group.visible) group.visible = true;
    group.position.set(focus.origin[0], focus.origin[1], focus.origin[2]);
    _target.set(focus.direction[0], focus.direction[1], focus.direction[2]).normalize();
    group.quaternion.copy(_quat.setFromUnitVectors(AXIS_Z, _target));
  });

  return (
    <group ref={groupRef} visible={false} userData={{ [VISION_CONFIG.excludeTag]: true }}>
      <mesh geometry={geometry} material={fillMaterial} />
      {/* Solid rim edge: line work over the 30% fill. */}
      <primitive object={rimLoop} />
    </group>
  );
}

const AXIS_Z = new Vector3(0, 0, 1);
