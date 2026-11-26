import { useEffect, useMemo, useRef } from 'react';
import type { Group } from 'three';
import {
  BufferGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineLoop,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { VISION_CONFIG, type RevealConeParams } from '@/core/config';
import { rimCirclePoints, sphericalCapParams } from './coneVolumeMath';

/**
 * Builds/places a vision-cone mesh from PURE parameters (SPEC 04 §2 pass 3,
 * E04 phase 4 placeholder — E09 connects real Autómata FSM data; SPEC 04 §4
 * requires the drawn cone to equal the detection cone, so the params it will
 * feed are exactly `{ origin, direction, angle, distance }`).
 *
 * Scene-composition helper only: no entity/level imports. The returned group
 * is tagged `userData.revealLayer = 'vision-cone'` so `RevealLayers` owns its
 * visibility and the 30% yellow ghost fill; the solid rim is drawn as a black
 * line loop ("relleno 30% + borde sólido").
 */
export function RevealCone(params: RevealConeParams) {
  const groupRef = useRef<Group>(null);

  // One-shot derivation from the pure params. The volume is centered on the
  // group origin (detection volumes are eye-centered spherical caps — issue
  // #117), opening +Z; the group quaternion maps +Z onto `direction`.
  const { geometry, rim, quaternion } = useMemo(() => {
    const { radius, thetaLength } = sphericalCapParams(params.distance, params.angle);
    const geometry = new SphereGeometry(radius, 32, 8, 0, Math.PI * 2, 0, thetaLength);
    geometry.rotateX(Math.PI / 2); // cap pole +Y → +Z

    // Solid rim: explicit boundary-circle line loop.
    const rim = new BufferGeometry();
    const segments = 64;
    const points: number[] = [];
    for (const point of rimCirclePoints(params.distance, params.angle, segments)) {
      points.push(point.x, point.y, point.z);
    }
    rim.setAttribute('position', new Float32BufferAttribute(points, 3));

    const quaternion = new Quaternion().setFromUnitVectors(
      new Vector3(0, 0, 1),
      new Vector3(...params.direction).normalize(),
    );
    return { geometry, rim, quaternion };
  }, [params]);

  const rimMaterial = useMemo(
    () =>
      new LineBasicMaterial({
        color: VISION_CONFIG.palette.lines,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
    [],
  );

  // Dispose GPU resources on unmount (dev rooms are mounted/unmounted freely).
  useEffect(() => {
    return () => {
      geometry.dispose();
      rim.dispose();
      rimMaterial.dispose();
    };
  }, [geometry, rim, rimMaterial]);

  const rimLoop = useMemo(() => new LineLoop(rim, rimMaterial), [rim, rimMaterial]);

  return (
    <group
      ref={groupRef}
      position={params.origin}
      quaternion={quaternion}
      userData={{ [VISION_CONFIG.revealTag]: 'vision-cone' }}
    >
      <mesh geometry={geometry} />
      {/* Solid rim edge: black line work over the 30% yellow fill. */}
      <primitive object={rimLoop} />
    </group>
  );
}
