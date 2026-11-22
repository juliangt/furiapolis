import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { PerspectiveCamera } from 'three';
import { Vector3 } from 'three';
import { CAMERA_CONFIG } from '@/core/config/camera.config';
import type { CameraModeDefinition } from '@/core/config/camera.config';
import { useSettingsStore } from '@/core/store';

interface ScriptedPose {
  position: [number, number, number];
  target: [number, number, number];
}

/**
 * Resuelve la pose deseada de un modo "scripted" en el instante `time`.
 * Sin `drift` configurado → trípode virtual (pose fija con suavizado).
 */
function resolveScriptedPose(mode: CameraModeDefinition, time: number): ScriptedPose {
  const drift = mode.drift;
  if (!drift) return { position: mode.position, target: mode.target };
  const angle = time * drift.angularSpeed;
  const height = drift.baseHeight + Math.sin(time * drift.bobSpeed) * drift.bobAmplitude;
  return {
    position: [Math.cos(angle) * drift.radius, height, Math.sin(angle) * drift.radius],
    target: mode.target,
  };
}

/**
 * Cámara dirigida por configuración. Se remonta en cada cambio de modo
 * (key={modeId} desde CameraRig) → estado interno limpio y colocación
 * instantánea; luego amortigua hacia la pose deseada cada frame.
 */
function ScriptedCamera({ mode }: { mode: CameraModeDefinition }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const elapsed = useRef(0);
  const desiredPosition = useMemo(() => new Vector3(), []);
  const desiredTarget = useMemo(() => new Vector3(), []);
  const currentTarget = useMemo(() => new Vector3(...mode.target), [mode]);

  useEffect(() => {
    const pose = resolveScriptedPose(mode, 0);
    camera.position.set(...pose.position);
    currentTarget.set(...pose.target);
    camera.lookAt(currentTarget);
  }, [camera, currentTarget, mode]);

  useFrame((_, delta) => {
    elapsed.current += delta;
    const pose = resolveScriptedPose(mode, elapsed.current);
    desiredPosition.set(...pose.position);
    desiredTarget.set(...pose.target);
    // Amortiguación exponencial independiente del framerate.
    const alpha = 1 - Math.exp(-mode.damping * delta);
    camera.position.lerp(desiredPosition, alpha);
    currentTarget.lerp(desiredTarget, alpha);
    camera.lookAt(currentTarget);
  });

  return null;
}

/**
 * Controlador de cámara desacoplado de la lógica de juego.
 * - 'orbit': delega en OrbitControls (entrada del usuario).
 * - resto: modos scripted declarados en CAMERA_CONFIG.modes.
 * Añadir un modo nuevo = añadir entrada en la config; nada más.
 */
export function CameraRig() {
  const modeId = useSettingsStore((state) => state.cameraModeId);
  const mode = CAMERA_CONFIG.modes[modeId];
  const camera = useThree((state) => state.camera) as PerspectiveCamera;

  // FOV y planos por modo (el Canvas solo define el inicial).
  // Mutación imperativa del objeto three.js: patrón idóneo en R3F; la regla
  // de inmutabilidad del compiler no aplica a la interop con el motor.
  /* eslint-disable react-hooks/immutability */
  useEffect(() => {
    camera.fov = mode.fov;
    camera.near = CAMERA_CONFIG.near;
    camera.far = CAMERA_CONFIG.far;
    camera.updateProjectionMatrix();
  }, [camera, mode]);
  /* eslint-enable react-hooks/immutability */

  if (modeId === 'orbit') {
    return (
      <OrbitControls
        makeDefault
        target={mode.target}
        enableDamping
        dampingFactor={0.08}
        minDistance={6}
        maxDistance={70}
        maxPolarAngle={Math.PI * 0.49}
      />
    );
  }

  return <ScriptedCamera key={modeId} mode={mode} />;
}
