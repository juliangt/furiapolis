import { useEffect, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { CapsuleCollider, RigidBody } from '@react-three/rapier';
import type { RapierRigidBody, RigidBodyTypeString } from '@react-three/rapier';
import { WORLD_PALETTE, type EntityKind, type Vec3 } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useGameStore } from '@/core/store';

export type ActorShape = 'cube' | 'sphere' | 'capsule';

export interface BaseActorProps {
  id: string;
  kind?: EntityKind;
  shape?: ActorShape;
  color?: string;
  /** false → cuerpo fijo (escenografía físicamente sólida). */
  dynamic?: boolean;
  /**
   * Tipo de cuerpo explícito (p. ej. `kinematicPosition` para controladores
   * cinemáticos). Si se define, tiene prioridad sobre `dynamic`.
   */
  bodyType?: RigidBodyTypeString;
  position?: Vec3;
  rotation?: Vec3;
  /**
   * Visual + colisionadores propios. Al pasar `children` el placeholder no se
   * renderiza y la detección automática de colisionadores se desactiva:
   * los children son responsables de montar los suyos (p. ej. `CapsuleCollider`).
   */
  children?: ReactNode;
  /**
   * Punto de extensión por frame: recibe el cuerpo Rapier ya resuelto.
   * Los futuros controladores (movimiento, IA) se enganchan aquí SIN tocar
   * la entidad base (principio abierto/cerrado).
   */
  onTick?: (body: RapierRigidBody, delta: number) => void;
}

const CAPSULE = { halfHeight: 0.35, radius: 0.4 } as const;

/**
 * Entidad base genérica: cuerpo físico opcional + visual placeholder.
 * Se registra sola en gameStore y emite `entity:spawned/removed` al bus.
 * No contiene ninguna mecánica: los sistemas de juego se suscriben aparte.
 */
export function BaseActor({
  id,
  kind = 'actor',
  shape = 'cube',
  color = WORLD_PALETTE.accentSteel,
  dynamic = true,
  bodyType,
  position,
  rotation,
  children,
  onTick,
}: BaseActorProps) {
  const bodyRef = useRef<RapierRigidBody>(null);
  const registerEntity = useGameStore((state) => state.registerEntity);
  const unregisterEntity = useGameStore((state) => state.unregisterEntity);

  useEffect(() => {
    registerEntity(id, kind);
    gameEvents.emit('entity:spawned', { id, kind });
    return () => {
      unregisterEntity(id);
      gameEvents.emit('entity:removed', { id });
    };
  }, [id, kind, registerEntity, unregisterEntity]);

  useFrame((_, delta) => {
    const body = bodyRef.current;
    if (onTick && body) onTick(body, delta);
  });

  const type: RigidBodyTypeString = bodyType ?? (dynamic ? 'dynamic' : 'fixed');

  return (
    <RigidBody
      ref={bodyRef}
      type={type}
      colliders={children ? false : shape === 'capsule' ? false : shape === 'sphere' ? 'ball' : 'cuboid'}
      position={position}
      rotation={rotation}
    >
      {children ?? (
        <>
          {shape === 'cube' && (
            <mesh castShadow receiveShadow>
              <boxGeometry args={[0.9, 0.9, 0.9]} />
              <meshStandardMaterial color={color} roughness={0.45} metalness={0.35} />
            </mesh>
          )}
          {shape === 'sphere' && (
            <mesh castShadow receiveShadow>
              <sphereGeometry args={[0.55, 24, 24]} />
              <meshStandardMaterial color={color} roughness={0.35} metalness={0.5} />
            </mesh>
          )}
          {shape === 'capsule' && (
            <>
              <mesh castShadow receiveShadow>
                <capsuleGeometry args={[CAPSULE.radius, CAPSULE.halfHeight * 2, 6, 16]} />
                <meshStandardMaterial color={color} roughness={0.5} metalness={0.25} />
              </mesh>
              <CapsuleCollider args={[CAPSULE.halfHeight, CAPSULE.radius]} />
            </>
          )}
        </>
      )}
    </RigidBody>
  );
}
