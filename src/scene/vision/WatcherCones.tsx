import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineLoop,
  MeshBasicMaterial,
  SphereGeometry,
} from 'three';
import { VISION_CONFIG } from '@/core/config';
import { useVisionStore } from '@/core/store';
import {
  getWatcherConeRegistrations,
  subscribeWatcherCones,
  type WatcherConeRegistration,
} from '@/core/systems';
import { isWatcherAcquired } from '@/core/systems/watcherFsm';
import { rimCirclePoints, sphericalCapParams } from './coneVolumeMath';

/**
 * Watcher detection-cone layer of Schematic Vision (SPEC 04 §4, E09 part 5,
 * issue #10 — RF-065: "el volumen exacto de detección coincide con el cono
 * dibujado").
 *
 * Consumes the `core/systems/watcherCones` registry: each Watcher registers
 * its cone with the SAME `WATCHER_DETECTION_CONFIG` angle/distance the
 * detection uses and mutates a frame-state object (eye anchor + yaw + FSM
 * state) from the very values fed to `evaluateDetection` — the drawn cone is
 * the detection volume by construction, never a hand-copied approximation.
 *
 * Rendering: spherical-cap detection volume centered on the eye, opening +Z,
 * yawed with the watcher (identical construction to `RevealCone`), 30% fill +
 * solid rim line loop. The fill
 * color shifts with the FSM phase (frame-side material writes, no React
 * state per frame): neutral yellow in patrol/search/stunned, warning orange
 * once acquired (alert/chase).
 *
 * Zero cost when Vision is off: the useFrame reads one boolean and skips
 * everything (the meshes stay invisible; transforms are only written while
 * Vision is active). React re-renders happen ONLY on registration changes
 * (watcher mount/unmount — never per frame, AGENTS.md rule 1).
 *
 * Scene-composition only: imports core (config/store/systems), never
 * entities/ or levels/ — the scene composes. Meshes are tagged
 * `excludeVision` so the schematic material swap never touches them (this
 * component owns their look entirely); with an empty registry it renders
 * nothing, so scenes without Watchers carry no cost.
 */
/** Module-level scratch color (suspicion lerp target — no per-frame alloc). */
const _suspiciousColor = new Color();

export function WatcherCones() {
  // Registration lifetime only (watcher mount/unmount fires the listener).
  // External-store subscription (`useSyncExternalStore`): the registry is
  // mutated by SIBLING effects (the Watchers' register effects fire their
  // notify BEFORE this component's subscribe in tree order), so a plain
  // render-time snapshot + effect subscription loses those notifications —
  // the store hook re-reads the snapshot consistently around subscription,
  // closing that mount-order race (StrictMode double-mount included).
  const registrations = useSyncExternalStore(
    subscribeWatcherCones,
    getWatcherConeRegistrations,
  );

  return (
    <>
      {registrations.map((registration) => (
        <WatcherCone key={registration.id} registration={registration} />
      ))}
    </>
  );
}

/** One drawn cone bound to one registration (frame-side mutation only). */
function WatcherCone({ registration }: { registration: WatcherConeRegistration }) {
  const groupRef = useRef<Group>(null);

  // Same pure derivation as `RevealCone` from the registered (detection) params:
  // spherical cap centered on the group origin (the eye), opening +Z; the frame loop sets the
  // group's position to the eye anchor and rotation.y to the watcher yaw —
  // exactly the `(sin yaw, 0, cos yaw)` forward the detection tests against.
  const { geometry, rim, rimLoop, fillMaterial } = useMemo(() => {
    // The detection volume IS a spherical cap (slant ≤ distance AND angle ≤
    // half angle — `isInsideCone`), so the drawn surface is that exact cap:
    // a sphere patch centered on the eye (issue #117 — a flat cone overstated
    // the rim reach by ~15%).
    const { radius, thetaLength } = sphericalCapParams(registration.distance, registration.angle);
    const geometry = new SphereGeometry(radius, 32, 8, 0, Math.PI * 2, 0, thetaLength);
    geometry.rotateX(Math.PI / 2); // cap pole +Y → +Z (opens toward +Z)

    const rim = new BufferGeometry();
    const segments = 64;
    const points: number[] = [];
    for (const point of rimCirclePoints(registration.distance, registration.angle, segments)) {
      points.push(point.x, point.y, point.z);
    }
    rim.setAttribute('position', new Float32BufferAttribute(points, 3));

    const rimMaterial = new LineBasicMaterial({
      color: VISION_CONFIG.watcherCone.rimColor,
      transparent: true,
      opacity: VISION_CONFIG.watcherCone.rimOpacity,
      depthWrite: false,
    });
    const fillMaterial = new MeshBasicMaterial({
      color: VISION_CONFIG.watcherCone.neutralColor,
      transparent: true,
      opacity: VISION_CONFIG.reveal.coneOpacity,
      side: 2 /* DoubleSide — readable from outside and inside the volume */,
      depthWrite: false,
    });
    return { geometry, rim, rimLoop: new LineLoop(rim, rimMaterial), fillMaterial };
  }, [registration]);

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
    if (!visionActive) {
      if (group.visible) group.visible = false;
      return;
    }

    // Frame-side pose from the SAME values the detection used this frame
    // (entity-mutated registry state — no React involvement).
    if (!group.visible) group.visible = true;
    const { state } = registration;
    group.position.set(state.eyeX, state.eyeY, state.eyeZ);
    group.rotation.y = state.yaw;

    // Color shifts with the FSM phase AND the suspicion buildup (material
    // write, not React state; issue #186 — the 0.3 s grace window reads in
    // Vision too via `suspicion`, lerp computed in place, no allocations).
    if (isWatcherAcquired(state.state)) {
      fillMaterial.color.set(VISION_CONFIG.watcherCone.alertColor);
    } else {
      fillMaterial.color.set(VISION_CONFIG.watcherCone.neutralColor);
      _suspiciousColor.set(VISION_CONFIG.watcherCone.suspiciousColor);
      fillMaterial.color.lerp(_suspiciousColor, state.suspicion);
    }
  });

  return (
    <group ref={groupRef} visible={false} userData={{ [VISION_CONFIG.excludeTag]: true }}>
      <mesh geometry={geometry} material={fillMaterial} />
      {/* Solid rim edge: line work over the 30% fill. */}
      <primitive object={rimLoop} />
    </group>
  );
}
